-- 提問：status 只有 pending（待審）與 published（已公開）；不要的直接刪除，不留底
CREATE TABLE IF NOT EXISTS qa (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  page    TEXT NOT NULL,
  q       TEXT NOT NULL,
  a       TEXT NOT NULL DEFAULT '',
  status  TEXT NOT NULL DEFAULT 'pending',
  created INTEGER NOT NULL,
  pub     INTEGER
);
CREATE INDEX IF NOT EXISTS qa_page ON qa(page, status, pub);
-- 次數限制：k 是每日更換的雜湊，不存 IP，過期即刪
CREATE TABLE IF NOT EXISTS rl (
  k   TEXT PRIMARY KEY,
  n   INTEGER NOT NULL,
  exp INTEGER NOT NULL
);
