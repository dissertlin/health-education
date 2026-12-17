/* 管理頁：單一 HTML，手機優先。讀者寫的內容一律用 value／textContent 放入，不當成 HTML。 */
export function adminPage(PAGES) {
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const html = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>提問審核｜林祐賸醫師衛教</title>
<style nonce="${nonce}">
:root{color-scheme:light dark;--bg:#f4f9fa;--card:#fff;--line:#d3e0e6;--ink:#18334d;--sub:#566a7c;--main:#0c6b62;--on:#fff;--red:#a83a30}
@media(prefers-color-scheme:dark){:root{--bg:#0f1720;--card:#17212c;--line:#2e3c49;--ink:#e8f1f5;--sub:#a3b4c1;--main:#7fd6cb;--on:#0f1720;--red:#f09a93}}
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.7 -apple-system,"PingFang TC","Noto Sans TC",sans-serif}
main{max-width:720px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:1.3rem;margin:0}.top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.tabs{display:flex;gap:8px;margin-bottom:14px}
button{font:inherit;font-weight:700;min-height:44px;padding:8px 16px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
button.p,.tabs [aria-pressed=true]{background:var(--main);color:var(--on);border-color:var(--main)}
button.d{color:var(--red)}button:disabled{opacity:.5}
button:focus-visible,textarea:focus-visible,input:focus-visible{outline:3px solid var(--main);outline-offset:2px}
.c{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-bottom:14px}
.m{font-size:.86rem;color:var(--sub);margin-bottom:8px}
label{display:block;font-size:.9rem;font-weight:700;margin:8px 0 4px}
textarea,input{width:100%;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink)}
textarea{resize:vertical}.b{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.b .d{margin-left:auto}
.s{min-height:1.7em;font-size:.9rem;margin-top:6px}.s.e{color:var(--red)}.n{color:var(--sub);padding:24px 0;text-align:center}
#login{max-width:340px;margin:12vh auto 0}#login button{width:100%;margin-top:12px}
</style></head><body><main>
<form id="login" hidden><h1>提問審核</h1><label for="pw">管理密碼</label>
<input id="pw" type="password" autocomplete="current-password" required><button class="p">登入</button><p class="s e" id="le" role="alert"></p></form>
<div id="app" hidden><div class="top"><h1>提問審核</h1><button id="out">登出</button></div>
<div class="tabs"><button data-t="pending"></button><button data-t="published"></button></div><div id="list"></div></div>
</main><script nonce="${nonce}">
const PAGES=${JSON.stringify(PAGES)};
const $=i=>document.getElementById(i);let items=[],tab="pending";
async function api(path,body){
  const r=await fetch("/admin/"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body||{})});
  const d=await r.json().catch(()=>({error:"連線失敗"}));
  if(r.status===401&&path!=="login")show(false);
  if(!r.ok)throw new Error(d.error||"連線失敗");return d;
}
function show(on){$("app").hidden=!on;$("login").hidden=on;if(!on)$("pw").focus()}
async function load(){try{items=(await api("list")).items;show(true);draw()}catch(e){show(false)}}
const day=t=>new Date(t*1000).toLocaleString("zh-TW",{dateStyle:"medium",timeStyle:"short"});
function el(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function draw(){
  for(const b of document.querySelectorAll(".tabs button")){const t=b.dataset.t;
    b.textContent=(t==="pending"?"待審核":"已公開")+" "+items.filter(i=>i.status===t).length;b.setAttribute("aria-pressed",t===tab)}
  const L=$("list");L.replaceChildren();const xs=items.filter(i=>i.status===tab);
  if(!xs.length)L.append(el("p","n",tab==="pending"?"目前沒有待審核的提問":"還沒有公開的問答"));
  for(const it of xs)L.append(card(it));
}
function card(it){
  const c=el("div","c"),id="i"+it.id;
  c.append(el("div","m",(PAGES[it.page]||it.page)+"・"+day(it.created)));
  const q=el("textarea"),a=el("textarea");q.id=id+"q";a.id=id+"a";q.rows=3;a.rows=5;q.value=it.q;a.value=it.a;q.maxLength=1000;a.maxLength=3000;
  const lq=el("label",0,"問題（公開前可修改，請刪掉能認出個人的內容）"),la=el("label",0,"回答");lq.htmlFor=q.id;la.htmlFor=a.id;
  const s=el("p","s");s.setAttribute("role","status");const b=el("div","b");
  const say=(m,e)=>{s.textContent=m;s.className="s"+(e?" e":"")};
  const run=async(f,msg)=>{b.querySelectorAll("button").forEach(x=>x.disabled=true);try{await f();say(msg)}catch(e){say(e.message,1)}b.querySelectorAll("button").forEach(x=>x.disabled=false)};
  const save=st=>run(async()=>{await api("save",{id:it.id,q:q.value,a:a.value,status:st});const moved=st!==it.status;
    Object.assign(it,{q:q.value.trim(),a:a.value.trim(),status:st});if(moved)draw()},"已儲存");
  const btn=(t,k,f)=>{const x=el("button",k,t);x.type="button";x.onclick=f;b.append(x);return x};
  if(it.status==="pending"){btn("公開回答","p",()=>save("published"));btn("存草稿","",()=>save("pending"))}
  else{btn("更新","p",()=>save("published"));btn("收回","",()=>save("pending"))}
  const del=btn("刪除","d",()=>{if(!del.dataset.y){del.dataset.y=1;del.textContent="確定刪除？無法復原";setTimeout(()=>{delete del.dataset.y;del.textContent="刪除"},4000);return}
    run(async()=>{await api("delete",{id:it.id});items=items.filter(x=>x!==it);draw()},"")});
  c.append(lq,q,la,a,b,s);return c;
}
$("login").onsubmit=async e=>{e.preventDefault();$("le").textContent="";try{await api("login",{password:$("pw").value});$("pw").value="";await load()}catch(x){$("le").textContent=x.message}};
$("out").onclick=async()=>{await api("logout").catch(()=>{});items=[];$("list").replaceChildren();show(false)};
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>{tab=b.dataset.t;draw()});
load();
</script></body></html>`;
  return new Response(html, { headers: {
    "content-type": "text/html; charset=utf-8", "cache-control": "no-store",
    "x-content-type-options": "nosniff", "referrer-policy": "same-origin", "x-robots-tag": "noindex",
    "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'` } });
}
