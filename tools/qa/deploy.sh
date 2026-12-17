#!/bin/bash
# 部署「想問林醫師」後端。可重複執行：已經做過的步驟會沿用。
# 用法：bash tools/qa/deploy.sh          （加 --password 只重設管理密碼）
set -euo pipefail
cd "$(dirname "$0")"
export CLOUDFLARE_ACCOUNT_ID=6f29348582c7dc6a06a07815777bded2
W="npx --yes wrangler"
URL=https://he-qa.dissertlin.workers.dev

if ! $W whoami </dev/null 2>&1 | grep -q "logged in"  || $W whoami </dev/null 2>&1 | grep -qi "not logged in"; then
  echo "▶ 登入 Cloudflare：瀏覽器會開啟，請按允許"
  $W login
fi

if [ "${1:-}" != "--password" ]; then
  db_id() { $W d1 list --json </dev/null 2>/dev/null | node -e '
    let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const i=s.indexOf("[");
    const x=i<0?null:JSON.parse(s.slice(i)).find(d=>d.name==="he-qa");process.stdout.write(x?x.uuid:"")})'; }
  echo "▶ 資料庫"
  ID=$(db_id)
  if [ -z "$ID" ]; then $W d1 create he-qa --location apac </dev/null; ID=$(db_id); fi
  [ -n "$ID" ] || { echo "✗ 沒有取得資料庫 id"; exit 1; }
  sed -i '' "s/^database_id = .*/database_id = \"$ID\"/" wrangler.toml
  $W d1 execute he-qa --remote --yes --file schema.sql </dev/null
  echo "▶ 部署"
  $W deploy </dev/null
fi

echo
echo "▶ 設定管理密碼：請自行輸入，至少 12 個字元（畫面只會顯示星號）"
while :; do
  $W secret put ADMIN_PASSWORD
  sleep 6
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "$URL/admin" || true)
  [ "$CODE" = 200 ] && break
  echo "管理頁回應 $CODE。密碼若少於 12 個字元不會生效，請再設定一次（要中止請按 Ctrl-C）。"
done
echo
echo "✓ 後端完成。管理頁：$URL/admin"
