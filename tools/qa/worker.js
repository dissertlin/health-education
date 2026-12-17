/* 想問林醫師：讀者提問 → 醫師審核 → 公開回答
 *
 *   GET  /q?p=主題        已公開的問答（公開）
 *   POST /ask             送出提問，一律進待審（公開）
 *   GET  /pending         待審數量，只有數字（每日 email 提醒用，公開）
 *   GET  /admin           管理頁
 *   /admin/*              登入、列表、儲存、公開、收回、刪除（需登入）
 *
 * 未審核的提問只有登入後看得到。不記錄 IP、姓名或聯絡方式。
 */
import { adminPage } from "./admin.js";

const PAGES = {
  mi: "心肌梗塞", angina: "心絞痛", cath: "心導管檢查與手術", "af-intro": "認識心房顫動",
  "af-meds": "心房顫動用藥指南", anticoag: "抗凝血藥與抗血小板藥", af: "心房顫動電燒手術",
  svt: "心室上頻脈", ep: "電生理檢查與電燒手術", brady: "心率過慢", pacemaker: "心臟節律器",
  bp: "血壓控制", oh: "姿態性低血壓", dm: "第二型糖尿病", lipid: "膽固醇", hf: "心臟衰竭", gout: "痛風控制"
};
const MAX_Q = 300, MAX_A = 3000, DAY = 86400;
const PER_IP = 5, PER_DAY = 100;          // 每人每日、全站每日的提問上限
const SESSION = 7 * DAY, MIN_PW = 12;

const enc = new TextEncoder();
const now = () => Math.floor(Date.now() / 1000);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");

async function hmac(env, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode("he-qa|" + env.ADMIN_PASSWORD),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
/* 等長比較，不因為哪個字錯而有時間差 */
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: {
    "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
    "x-content-type-options": "nosniff", ...extra } });
}
const fail = (msg, status = 400, extra) => json({ error: msg }, status, extra);

function cors(req, env) {
  const o = req.headers.get("origin") || "";
  const ok = (env.ORIGINS || "").split(",").map(s => s.trim()).includes(o);
  return ok ? { "access-control-allow-origin": o, "vary": "origin",
    "access-control-allow-methods": "GET,POST", "access-control-allow-headers": "content-type" } : { vary: "origin" };
}

/* 計次，回傳目前次數 */
async function hit(env, key, ttl) {
  const t = now();
  const r = await env.DB.prepare(
    `INSERT INTO rl(k,n,exp) VALUES(?1,1,?2)
     ON CONFLICT(k) DO UPDATE SET n = CASE WHEN exp < ?3 THEN 1 ELSE n+1 END,
                                  exp = CASE WHEN exp < ?3 THEN ?2 ELSE exp END
     RETURNING n`).bind(key, t + ttl, t).first();
  return r.n;
}
async function ipKey(req, env, what) {
  const ip = req.headers.get("cf-connecting-ip") || "local";
  const day = new Date().toISOString().slice(0, 10);
  return what + ":" + (await hmac(env, `${what}|${day}|${ip}`)).slice(0, 24);
}

/* 個資與連結：命中就請讀者刪掉再送 */
const BLOCK = [
  [/(?:\+?886[-\s]?|0)9\d{2}[-\s]?\d{3}[-\s]?\d{3}/, "手機號碼"],
  [/(?:^|\D)0[2-8]\d?[-\s)]{0,2}\d{3,4}[-\s]?\d{4}(?!\d)/, "電話號碼"],
  [/(?:^|[^A-Za-z])[A-Za-z][1289]\d{8}(?!\d)/, "身分證或居留證字號"],
  [/病歷號?碼?\D{0,4}\d{5,}/, "病歷號"],
  [/[^\s@]+@[^\s@]+\.[^\s@]+/, "電子郵件"],
  [/https?:\/\/|www\.|\.(?:com|net|tw|cc|shop|top|xyz)\b|line\s*id/i, "網址或帳號"],
];

async function ask(req, env) {
  const h = cors(req, env);
  if (!h["access-control-allow-origin"]) return fail("來源不允許", 403);
  const raw = await req.text();
  if (raw.length > 4000) return fail("內容太長", 413, h);
  let b; try { b = JSON.parse(raw); } catch { return fail("格式錯誤", 400, h); }
  if (!b || typeof b !== "object") return fail("格式錯誤", 400, h);
  if (b.website) return json({ ok: true }, 200, h);               // 誘餌欄位：機器人才會填
  if (!Object.hasOwn(PAGES, b.page)) return fail("這個主題還沒有開放提問", 400, h);
  if (b.agree !== true) return fail("請先勾選確認", 400, h);

  const q = String(b.q || "").normalize("NFC").replace(/[\u0000-\u0009\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "").trim();
  const len = [...q].length;
  if (len < 5) return fail("問題太短了，請再多寫幾個字", 400, h);
  if (len > MAX_Q) return fail(`請縮短在 ${MAX_Q} 字以內`, 400, h);
  const flat = q.normalize("NFKC");                               // 全形數字也要抓得到；存的仍是原文
  for (const [re, name] of BLOCK)
    if (re.test(flat)) return fail(`內容裡好像有${name}，為了保護您的隱私，請刪掉後再送出`, 400, h);

  await env.DB.prepare("DELETE FROM rl WHERE exp < ?").bind(now()).run();
  if (await hit(env, await ipKey(req, env, "ask"), DAY) > PER_IP)
    return fail("今天送出的問題已達上限，請明天再試", 429, h);
  if (await hit(env, "all:" + new Date().toISOString().slice(0, 10), DAY) > PER_DAY)
    return fail("今天收到的問題已經額滿，請明天再試", 429, h);

  await env.DB.prepare("INSERT INTO qa(page,q,created) VALUES(?,?,?)").bind(b.page, q, now()).run();
  return json({ ok: true }, 200, h);
}

async function list(url, req, env) {
  const h = cors(req, env), p = url.searchParams.get("p");
  if (!Object.hasOwn(PAGES, p || "")) return fail("沒有這個主題", 404, h);
  const { results } = await env.DB.prepare(
    "SELECT id,q,a,pub FROM qa WHERE page=? AND status='published' ORDER BY pub DESC LIMIT 100").bind(p).all();
  return json({ items: results }, 200, h);
}

/* ---------- 管理 ---------- */
const COOKIE = "heqa";
async function loggedIn(req, env) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)heqa=(\d+)\.([0-9a-f]{64})/);
  if (!m || Number(m[1]) < now()) return false;
  return same(m[2], await hmac(env, "session|" + m[1]));
}
const cookie = (v, age) => `${COOKIE}=${v}; Path=/admin; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

async function admin(url, req, env) {
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < MIN_PW)
    return fail(`尚未設定管理密碼（至少 ${MIN_PW} 個字元）`, 503);
  if (url.pathname === "/admin" && req.method === "GET") return adminPage(PAGES);
  if (req.method !== "POST") return fail("找不到", 404);
  if (req.headers.get("origin") !== url.origin) return fail("來源不允許", 403);

  let b; try { b = await req.json(); } catch { b = null; }
  if (!b || typeof b !== "object") return fail("格式錯誤");

  if (url.pathname === "/admin/login") {
    const k = await ipKey(req, env, "login");
    if (await hit(env, k, 900) > 8) return fail("嘗試太多次，請 15 分鐘後再試", 429);
    const a = await hmac(env, "pw|" + String(b.password || "")), c = await hmac(env, "pw|" + env.ADMIN_PASSWORD);
    if (!same(a, c)) return fail("密碼不正確", 401);
    await env.DB.prepare("DELETE FROM rl WHERE k=?").bind(k).run();
    const exp = now() + SESSION;
    return json({ ok: true }, 200, { "set-cookie": cookie(`${exp}.${await hmac(env, "session|" + exp)}`, SESSION) });
  }
  if (url.pathname === "/admin/logout") return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });
  if (!await loggedIn(req, env)) return fail("請先登入", 401);

  if (url.pathname === "/admin/list") {
    const { results } = await env.DB.prepare(
      "SELECT * FROM qa ORDER BY status='published', COALESCE(pub,created) DESC LIMIT 500").all();
    return json({ items: results });
  }

  const id = Number(b.id);
  if (!Number.isInteger(id)) return fail("格式錯誤");
  const row = await env.DB.prepare("SELECT * FROM qa WHERE id=?").bind(id).first();
  if (!row) return fail("這則提問已經不在了", 404);

  if (url.pathname === "/admin/delete") {
    await env.DB.prepare("DELETE FROM qa WHERE id=?").bind(id).run();
    return json({ ok: true });
  }
  if (url.pathname === "/admin/save") {
    const q = String(b.q ?? "").trim(), a = String(b.a ?? "").trim();
    if (!q) return fail("問題不能是空的");
    if (q.length > 1000 || a.length > MAX_A) return fail("內容太長");
    if (!["pending", "published"].includes(b.status)) return fail("格式錯誤");
    if (b.status === "published" && !a) return fail("還沒有寫回答，不能公開");
    const pub = b.status === "published" ? (row.pub || now()) : null;
    await env.DB.prepare("UPDATE qa SET q=?,a=?,status=?,pub=? WHERE id=?").bind(q, a, b.status, pub, id).run();
    return json({ ok: true });
  }
  return fail("找不到", 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) return await admin(url, req, env);
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req, env) });
      // 提問計次的雜湊以管理密碼為鹽，沒設定就不開放
      if (url.pathname === "/ask" && req.method === "POST")
        return env.ADMIN_PASSWORD ? await ask(req, env) : fail("尚未開放", 503, cors(req, env));
      if (url.pathname === "/q" && req.method === "GET") return await list(url, req, env);
      if (url.pathname === "/pending" && req.method === "GET")
        return json(await env.DB.prepare("SELECT COUNT(*) AS n FROM qa WHERE status='pending'").first());
      return fail("找不到", 404);
    } catch (e) {
      console.error(e);
      return fail("系統忙碌中，請稍後再試", 500, cors(req, env));
    }
  }
};
