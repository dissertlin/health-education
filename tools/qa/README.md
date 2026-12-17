# 想問林醫師

讀者在詳細版提問 → 進待審區 → 醫師在管理頁修改、回答、公開 → 出現在該頁。
沒有公開的提問，只有登入管理頁才看得到。

| 檔案 | 用途 |
|---|---|
| `worker.js`、`admin.js` | 後端與管理頁（Cloudflare Worker `he-qa`，與瀏覽計數器各自獨立） |
| `schema.sql` | 資料表 |
| `build.py` | 把區塊裝進詳細版、產生送出前比對用的知識庫；**改過詳細版內容後要重跑** |
| `../../assets/ask/` | 頁面用的程式、樣式與知識庫 |

## 本機試用

    cd tools/qa && cp .dev.vars.example .dev.vars
    npx wrangler d1 execute he-qa --local --file schema.sql
    npx wrangler dev --port 8787
    # 另一個視窗，在專案根目錄
    python3 -m http.server 8778

頁面 http://localhost:8778/af/#ask　管理頁 http://localhost:8787/admin

## 上線

    cd tools/qa
    npx wrangler d1 create he-qa                  # 把 id 填進 wrangler.toml
    npx wrangler d1 execute he-qa --remote --file schema.sql
    npx wrangler deploy
    npx wrangler secret put ADMIN_PASSWORD        # 由醫師本人輸入，至少 12 個字元

然後推送網頁。換密碼：再執行一次最後一行，舊的登入會立刻失效。

## 限制與隱私

- 每人每天 5 題、全站每天 100 題；登入 15 分鐘內錯 8 次就鎖定
- 不存 IP，只存每日更換的雜湊用來計次，隔天清除
- 手機、市話、身分證字號、病歷號、email、網址會擋下；**姓名擋不了，公開前要自己看過**
- 刪除是真的刪除，沒有備份
