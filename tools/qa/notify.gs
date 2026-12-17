/* 想問林醫師：每天早上 8 點檢查，有待審提問才寄信提醒自己。
 * 放在 Google Apps Script；執行一次 setup 就完成設定，重複執行不會重複寄。
 * 信裡只有數量與管理頁連結，不含提問內容。
 */
const API = "https://he-qa.dissertlin.workers.dev";

function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("checkQuestions").timeBased()
    .everyDays(1).atHour(8).nearMinute(0).inTimezone("Asia/Taipei").create();
  send_("【想問林醫師】email 提醒設定完成",
    "以後每天早上 8 點左右檢查一次，有待審核的提問才會寄信。\n\n目前待審核：" + count_() + " 題");
}

function checkQuestions() {
  const n = count_();
  if (n > 0) send_("【想問林醫師】有 " + n + " 題待審核", "目前有 " + n + " 題待審核。");
}

function count_() {
  // 連不上時會出錯，Google 會另外寄「執行失敗」通知，不會默默漏掉
  return JSON.parse(UrlFetchApp.fetch(API + "/pending").getContentText()).n;
}

function send_(subject, text) {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), subject, text + "\n\n管理頁：" + API + "/admin");
}
