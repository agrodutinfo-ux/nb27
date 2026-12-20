/**
 * নববর্ষ কুইজ-২০২৭ — Google Apps Script ব্যাকএন্ড (ডাটাবেস = Google Sheet)
 * -----------------------------------------------------------------------
 * এই কোড Google Sheet-কে ডাটাবেস বানিয়ে একটা API সার্ভার তৈরি করে।
 * কোনো ট্যাব/হেডার নিজে লিখতে হবে না — নিচের setup() একবার Run করলেই সব তৈরি হয়ে যায়।
 * আগে Run করা থাকলেও আবার Run করা নিরাপদ (পুরনো ডেটা মোছে না)।
 *
 * সেটআপের ধাপগুলো README_BN.md ফাইলে দেখুন।
 *
 * নিরাপত্তার মূল কথা:
 *  - প্রশ্ন শুধু startQuiz-এ, কুইজের শুরুর সময় পার হওয়ার পর, কনফার্মড শিক্ষার্থীকে যায়। তার আগে ব্রাউজারের
 *    Inspect/Network-এ প্রশ্নের কিছুই থাকে না। সঠিক উত্তর কখনোই ব্রাউজারে যায় না।
 *  - নম্বর গোনা হয় সার্ভারে। শুরু ও জমার সময় সার্ভারের ঘড়িতে (মিলিসেকেন্ড) রেকর্ড হয়।
 */

const DEFAULT_ADMIN_USERNAME = "admin";
const DEFAULT_ADMIN_PASSWORD = "nobo2027"; // ডিপ্লয়ের পরই অ্যাডমিন প্যানেল থেকে বদলে ফেলুন
const MAIL_NAME = "নববর্ষ কুইজ-২০২৭ — অগ্রদূত";
const IMAGE_FOLDER = "Noboborsho Quiz Question Images";
const NEGATIVE_FRACTION = 0.25; // নেগেটিভ মার্কিং = প্রশ্নের নম্বরের ২৫%
const ADMIN_TOKEN_TTL_MS = 12 * 3600000; // অ্যাডমিন লগইন ১২ ঘণ্টা পর নিজে থেকে বন্ধ
const BACKUP_FOLDER = "Noboborsho Quiz Backups";
const SIG_FOLDER = "Noboborsho Quiz Signatures";
const SUBMIT_GRACE_MS = 6000; // সময় শেষের পর এতটুকু দেরিতে আসা জমা গ্রহণযোগ্য (নেটওয়ার্ক দেরি)

const REG_HEADERS = ["id", "name", "className", "institution", "division", "phone", "email", "password", "bkashSender", "transactionId", "status", "note", "createdAt", "studentToken", "resetHash", "resetExpires", "resetTries", "resetSentAt", "nameEn", "institutionEn", "whatsapp"];
const NOTICE_HEADERS = ["id", "message", "active", "createdAt"];
const CONTACT_HEADERS = ["id", "email", "phone", "message", "status", "createdAt"];
const QUESTION_HEADERS = ["id", "text", "imageUrl", "optionsJson", "correct", "active", "fixedOrder", "createdAt"];
const QUIZ_HEADERS = ["id", "title", "startAt", "durationMin", "questionCount", "marksPerQuestion", "negative", "entryWindowMin", "maxTabSwitches", "rules", "status", "mailSentAt", "createdAt", "certPublished", "certWinners", "certSigners", "certAuto", "certMailedAt", "certMailNext", "resultPublished", "resultMailedAt", "resultMailNext", "remindMailedAt", "perQuestionSec", "forceFs", "titleEn", "certLang", "vivaLink", "vivaAt", "vivaNote", "vivaSlots", "feedbackOpen", "feedbackQs"];
const ATTEMPT_HEADERS = [
  "id", "quizId", "registrationId", "name", "className", "institution", "phone", "status",
  "startedAtMs", "submittedAtMs", "deadlineMs", "orderJson", "answersJson", "answered",
  "tab", "shot", "fsexit", "devtools", "copy", "rightclick", "resumes", "deviceToken",
  "lastSeenMs", "currentIndex", "eventsJson", "score", "correct", "wrong", "unanswered",
  "timeMs", "cancelReason", "submitReason", "createdAt",
  // নিরাপত্তা-বিশ্লেষণ: প্রশ্নভিত্তিক টেলিমেট্রি, ডিভাইস-পরিচিতি, নম্বর-কর্তন ও রিভিউ
  "teleJson", "fp", "ip", "qStartMs", "rawScore", "penalty", "penaltyNote", "reviewStatus", "reviewNote",
  // ভাইভা (বাতিল/অটো-জমা হওয়াদের জন্য) ও রিসেটের পর দেরিতে ঢোকার সুযোগ
  "vivaStatus", "vivaMailedAt", "vivaScore", "vivaNote", "resetPassUntil", "vivaSlot",
];

const CERT_TEXT_KEYS = ["orgName", "titleParticipation", "titleWinner", "ribbon", "lead", "bodyParticipation", "bodyWinner"];
const DEFAULT_SETTINGS = { registrationDeadline: "", regFee: 16, bkashNumber: "01872821870", siteUrl: "", maintenanceMode: "FALSE", syncSeconds: 5, mailRelays: "[]" };
const EVENT_COUNTERS = { tab: "tab", shot: "shot", fsexit: "fsexit", devtools: "devtools", copy: "copy", rightclick: "rightclick" };
const DONE_STATUSES = ["submitted", "auto_submitted", "timeout"];
const FEEDBACK_HEADERS = ["key", "quizId", "registrationId", "name", "className", "institution", "phone", "answersJson", "createdAt", "updatedAt"];

/* =====================================================================
 * সেটআপ
 * ===================================================================== */

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const defs = [
    ["Registrations", REG_HEADERS],
    ["Settings", ["key", "value"]],
    ["Admins", ["username", "passwordHash", "token", "tokenAt"]],
    ["AuditLog", ["time", "admin", "action", "detail"]],
    ["Signatories", ["id", "name", "designation", "fileId", "createdAt"]],
    ["Announcements", ["id", "quizId", "message", "createdAtMs"]],
    ["Notices", NOTICE_HEADERS],
    ["Contacts", CONTACT_HEADERS],
    ["Questions", QUESTION_HEADERS],
    ["Quizzes", QUIZ_HEADERS],
    ["Attempts", ATTEMPT_HEADERS],
    ["Feedback", FEEDBACK_HEADERS],
  ];
  defs.forEach(function (d) {
    let sh = ss.getSheetByName(d[0]);
    if (!sh) sh = ss.insertSheet(d[0]);
    ensureHeaders_(sh, d[1]);
  });
  // ডিফল্ট শিট (Sheet1) থাকলে মুছে ফেলা
  const first = ss.getSheetByName("Sheet1") || ss.getSheetByName("শিট1");
  if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) ss.deleteSheet(first);

  // ফোন, ট্রানজেকশন আইডি ও সময় যেন সংখ্যা/তারিখ হয়ে না যায় — প্লেইন টেক্সট
  forceTextColumn_(getSheet_("Registrations"), REG_HEADERS.indexOf("phone") + 1);
  forceTextColumn_(getSheet_("Registrations"), REG_HEADERS.indexOf("bkashSender") + 1);
  forceTextColumn_(getSheet_("Registrations"), REG_HEADERS.indexOf("transactionId") + 1);
  forceTextColumn_(getSheet_("Quizzes"), QUIZ_HEADERS.indexOf("startAt") + 1);
  forceTextColumn_(getSheet_("Attempts"), ATTEMPT_HEADERS.indexOf("phone") + 1);

  // সেটিংস
  const st = getSheet_("Settings");
  const existing = st.getDataRange().getValues().slice(1).map(function (r) { return r[0]; });
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
    if (existing.indexOf(k) === -1) putSetting_(st, 0, k, DEFAULT_SETTINGS[k]);
  });
  // আগে নম্বর হিসেবে জমা হয়ে শুরুর ০ হারিয়ে গেলে ঠিক করে দেওয়া
  const bRow = findRow_(st, "bkashNumber", 1);
  if (bRow > 0) putSetting_(st, bRow, "bkashNumber", normPhone_(st.getRange(bRow, 2).getValue()));

  // ডিফল্ট অ্যাডমিন
  const ad = getSheet_("Admins");
  if (ad.getLastRow() < 2) ad.appendRow([DEFAULT_ADMIN_USERNAME, hashPw_(DEFAULT_ADMIN_PASSWORD), ""]);

  ensureHeaders_(getSheet_("Admins"), ["username", "passwordHash", "token", "tokenAt"]);
  installTriggers_();
  Logger.log("সেটআপ সম্পন্ন! এখন Deploy → New deployment (বা Manage deployments → New version) করুন।");
  Logger.log("অ্যাডমিন লগইন — username: " + DEFAULT_ADMIN_USERNAME + " | password: " + DEFAULT_ADMIN_PASSWORD);
}

/** প্রতি ৫ মিনিটে: যাদের সময় শেষ হয়ে গেছে কিন্তু ব্রাউজার বন্ধ করে চলে গেছে, তাদের উত্তর নিজে নিজে জমা করে নেয়। */
function installTriggers_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (["finalizeExpiredTick", "backupTick"].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("finalizeExpiredTick").timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger("backupTick").timeBased().everyDays(1).atHour(3).create(); // প্রতি রাতে শিটের ব্যাকআপ কপি
}

function finalizeExpiredTick() {
  finalizeExpired_("");
  try { certAutoTick_(); } catch (e) { Logger.log("certAuto: " + e); }
  try { reminderTick_(); } catch (e) { Logger.log("reminder: " + e); }
  try { vivaMailTick_(); } catch (e) { Logger.log("viva: " + e); }
}

/* =====================================================================
 * শিট সহায়ক ফাংশন
 * ===================================================================== */

function getSheet_(name) {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
}

function ensureHeaders_(sheet, headers) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    return;
  }
  const existing = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  headers.forEach(function (h) {
    if (existing.indexOf(h) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(h);
      existing.push(h);
    }
  });
}

function forceTextColumn_(sheet, colIndex) {
  if (colIndex < 1) return;
  sheet.getRange(1, colIndex, Math.max(sheet.getMaxRows(), 1000), 1).setNumberFormat("@");
}

function headers_(sheet) {
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
}

function rowToObj_(hs, vals) {
  const o = {};
  hs.forEach(function (h, i) { o[h] = vals[i]; });
  return o;
}

function sheetObjects_(sheet) {
  const last = sheet.getLastRow();
  if (last < 2) return [];
  const hs = headers_(sheet);
  const vals = sheet.getRange(2, 1, last - 1, hs.length).getValues();
  return vals.map(function (r, i) {
    const o = rowToObj_(hs, r);
    o._row = i + 2;
    return o;
  });
}

/** যে কলামগুলোর মান সবসময় টেক্সট থাকতে হবে (শুরুর ০ যেন না হারায়, তারিখ-স্ট্রিং যেন তারিখ না হয়ে যায়) */
// ব্যবহারকারীর লেখা সব টেক্সট-কলাম "@" ফরম্যাটে: ০ হারায় না, আর "=…" দিয়ে শুরু হলেও Sheets সেটাকে সূত্র (formula) হিসেবে চালায় না
const TEXT_HEADERS = ["phone", "bkashSender", "transactionId", "startAt", "name", "nameEn", "institution", "institutionEn", "whatsapp", "division", "className", "email", "message", "text", "title", "rules", "note", "detail", "admin", "action", "designation"];

/** নামের সাথে মিলিয়ে সঠিক কলামে নতুন সারি বসায় (হেডারের ক্রম বদলালেও ঠিক থাকে)।
 *  আগে ওই সারির টেক্সট-কলামগুলোকে "@" ফরম্যাট করে নেয়, তাই 01712… কখনো 1712… হয়ে যায় না। */
function appendByHeaders_(sheet, obj, noLock) {
  const hs = headers_(sheet);
  const row = hs.map(function (h) { return Object.prototype.hasOwnProperty.call(obj, h) && obj[h] !== undefined && obj[h] !== null ? obj[h] : ""; });
  const lock = noLock ? null : LockService.getScriptLock();
  if (lock) lock.waitLock(20000);
  try {
    const r = sheet.getLastRow() + 1;
    hs.forEach(function (h, i) {
      if (TEXT_HEADERS.indexOf(h) >= 0) sheet.getRange(r, i + 1).setNumberFormat("@");
    });
    sheet.getRange(r, 1, 1, hs.length).setValues([row]);
  } finally {
    if (lock) lock.releaseLock();
  }
}

function writeRow_(sheet, row, hs, obj) {
  hs.forEach(function (h, i) {
    if (TEXT_HEADERS.indexOf(h) >= 0) sheet.getRange(row, i + 1).setNumberFormat("@");
  });
  sheet.getRange(row, 1, 1, hs.length).setValues([hs.map(function (h) { return obj[h] === undefined || obj[h] === null ? "" : obj[h]; })]);
}

/** কোনো একটা কলামে (ডিফল্ট ১ম = id) হুবহু মিল খুঁজে সারি নম্বর দেয়; না পেলে -১ */
function findRow_(sheet, value, col) {
  const last = sheet.getLastRow();
  if (last < 2 || value === undefined || value === null || value === "") return -1;
  const f = sheet.getRange(2, col || 1, last - 1, 1).createTextFinder(String(value)).matchEntireCell(true).matchCase(false).findNext();
  return f ? f.getRow() : -1;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function ok_(data) { return jsonOut_({ ok: true, data: data === undefined ? {} : data }); }
function fail_(message, code) { return jsonOut_({ ok: false, message: message, code: code || "" }); }

function pj_(s, def) {
  try { return s ? JSON.parse(s) : def; } catch (e) { return def; }
}
function isTrue_(v) { return v === true || String(v).toUpperCase() === "TRUE"; }
function toIso_(v) {
  if (v instanceof Date) return v.toISOString();
  return String(v || "");
}
function uuid_() { return Utilities.getUuid(); }
function hashPw_(pw) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, "bq26|" + String(pw) + "|agrodut", Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ("0" + (b & 0xff).toString(16)).slice(-2); }).join("");
}
function shuffle_(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function normPhone_(v) {
  let s = String(v || "").replace(/[^0-9]/g, "");
  if (s.length === 10 && s.charAt(0) === "1") s = "0" + s;
  return s;
}

/* ---- ক্যাশ ---- */
function cacheGet_(key) {
  try { const v = CacheService.getScriptCache().get(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function cachePut_(key, obj, sec) {
  try { CacheService.getScriptCache().put(key, JSON.stringify(obj), sec); } catch (e) { /* ignore */ }
}
function cacheDrop_(keys) {
  try { CacheService.getScriptCache().removeAll(keys); } catch (e) { /* ignore */ }
}

/* =====================================================================
 * সেটিংস
 * ===================================================================== */

function getSettings_() {
  let s = cacheGet_("settings_v1");
  if (!s) {
    s = {};
    getSheet_("Settings").getDataRange().getValues().slice(1).forEach(function (r) { s[r[0]] = r[1]; });
    cachePut_("settings_v1", s, 30);
  }
  s.maintenanceMode = isTrue_(s.maintenanceMode);
  return s;
}

function setSettings_(body) {
  const allowed = ["regFee", "bkashNumber", "siteUrl", "maintenanceMode", "syncSeconds", "registrationDeadline"];
  const sh = getSheet_("Settings");
  const rows = sh.getDataRange().getValues();
  const idx = {};
  for (let i = 1; i < rows.length; i++) idx[rows[i][0]] = i + 1;
  allowed.forEach(function (k) {
    if (body[k] === undefined) return;
    let v = k === "bkashNumber" ? normPhone_(body[k]) : body[k];
    if (k === "registrationDeadline") { // ফাঁকা = ডেডলাইন নেই; নইলে সঠিক তারিখ-সময় (ISO) হতে হবে
      v = String(v || "").trim();
      if (v && isNaN(new Date(v).getTime())) return;
    }
    putSetting_(sh, idx[k], k, v);
  });
  cacheDrop_(["settings_v1", "public_v1"]);
}

/** একটা সেটিংস লাইন লেখে; বিকাশ নম্বর "@" (টেক্সট) ফরম্যাটে, যাতে শুরুর ০ থেকে যায় */
function putSetting_(sh, row, key, value) {
  const r = row || sh.getLastRow() + 1;
  if (!row) sh.getRange(r, 1).setValue(key);
  const cell = sh.getRange(r, 2);
  if (key === "bkashNumber" || key === "registrationDeadline") cell.setNumberFormat("@");
  cell.setValue(key === "bkashNumber" || key === "registrationDeadline" ? String(value) : value);
}

/** নিবন্ধনের শেষ সময় (মিলিসেকেন্ড); ০ = ডেডলাইন নেই */
function regDeadlineMs_() {
  const raw = getSettings_().registrationDeadline;
  if (!raw) return 0;
  const ms = new Date(raw instanceof Date ? raw : String(raw)).getTime();
  return isNaN(ms) ? 0 : ms;
}

function syncSeconds_() {
  const n = +getSettings_().syncSeconds;
  return n >= 2 ? n : 5;
}

/** সবার জন্য খোলা তথ্য: ফি, বিকাশ নম্বর, পরবর্তী কুইজ (শুধু নাম ও সময়) */
function publicSettings_() {
  let p = cacheGet_("public_v1");
  if (!p) {
    const s = getSettings_();
    const now = Date.now();
    const upcoming = allQuizzes_()
      .filter(function (q) { return q.status === "published" && now <= new Date(q.startAt).getTime() + q.entryWindowMin * 60000; })
      .sort(function (a, b) { return new Date(a.startAt) - new Date(b.startAt); });
    const n = upcoming[0];
    p = {
      regFee: +s.regFee || 16,
      bkashNumber: normPhone_(s.bkashNumber),
      siteUrl: String(s.siteUrl || ""),
      maintenanceMode: s.maintenanceMode,
      registrationDeadlineMs: regDeadlineMs_(),
      syncSeconds: syncSeconds_(),
      nextQuiz: n ? { id: n.id, title: n.title, startAt: n.startAt, durationMin: n.durationMin, questionCount: n.questionCount } : null,
    };
    cachePut_("public_v1", p, 15);
  }
  p.serverNow = Date.now();
  p.registrationClosed = p.registrationDeadlineMs > 0 && p.serverNow > p.registrationDeadlineMs;
  return p;
}

/* ---- নিরাপত্তা সহায়ক: লগইনে ভুল-চেষ্টার সীমা, লেখা পরিষ্কার, অডিট লগ ---- */

function lockKey_(kind, id) { return "lk_" + kind + "_" + hashPw_(String(id).toLowerCase()).slice(0, 16); }
function isLocked_(kind, id, limit) {
  const c = cacheGet_(lockKey_(kind, id));
  return !!c && c.n >= (limit || 5);
}
function noteFail_(kind, id) {
  const k = lockKey_(kind, id);
  const c = cacheGet_(k) || { n: 0 };
  cachePut_(k, { n: c.n + 1 }, 900); // ১৫ মিনিট
}
function clearFails_(kind, id) { cacheDrop_([lockKey_(kind, id)]); }

/** ব্যবহারকারীর লেখা টেক্সট: কন্ট্রোল-অক্ষর বাদ, দৈর্ঘ্যের সীমা, শুরুতে = + - @ থাকলে সরিয়ে দেওয়া (Excel/Sheets সূত্র-ইনজেকশন ঠেকাতে) */
function safeText_(v, max) {
  return String(v === undefined || v === null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max || 200).replace(/^[=+\-@\s]+/, "").trim();
}

function audit_(admin, action, detail) {
  try {
    appendByHeaders_(getSheet_("AuditLog"), { time: new Date().toISOString(), admin: String(admin || ""), action: String(action), detail: String(detail || "").slice(0, 300) });
  } catch (e) { Logger.log("audit: " + e); }
}

function auditList_() {
  const sh = getSheet_("AuditLog");
  const last = sh.getLastRow();
  if (last < 2) return [];
  const from = Math.max(2, last - 149);
  return sh.getRange(from, 1, last - from + 1, 4).getValues().map(function (r) { return { time: toIso_(r[0]), admin: String(r[1]), action: String(r[2]), detail: String(r[3]) }; }).reverse();
}

/* =====================================================================
 * অ্যাডমিন অথ
 * ===================================================================== */

const ADMIN_HEADERS = ["username", "passwordHash", "token", "tokenAt"];

/** টোকেন ঠিক থাকলে অ্যাডমিনের ইউজারনেম, নইলে "" (১২ ঘণ্টা পর মেয়াদ শেষ) */
function checkAdmin_(token) {
  if (!token) return "";
  const c = cacheGet_("adm_" + token);
  if (c && c.u) return c.u;
  const sh = getSheet_("Admins");
  ensureHeaders_(sh, ADMIN_HEADERS);
  const row = findRow_(sh, token, 3);
  if (row < 0) return "";
  const at = +sh.getRange(row, 4).getValue() || 0;
  if (at && Date.now() - at > ADMIN_TOKEN_TTL_MS) return "";
  if (!at) sh.getRange(row, 4).setValue(Date.now()); // পুরনো টোকেন — এখন থেকে ১২ ঘণ্টা
  const u = String(sh.getRange(row, 1).getValue());
  cachePut_("adm_" + token, { u: u }, 120);
  return u;
}

function adminLogin_(username, password) {
  const sh = getSheet_("Admins");
  ensureHeaders_(sh, ADMIN_HEADERS);
  const rows = sh.getDataRange().getValues();
  const h = hashPw_(password);
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(username) && String(rows[i][1]) === h) {
      const old = String(rows[i][2] || "");
      if (old) cacheDrop_(["adm_" + old]);
      const token = uuid_();
      sh.getRange(i + 1, 3).setValue(token);
      sh.getRange(i + 1, 4).setValue(Date.now());
      return token;
    }
  }
  return null;
}

function adminChangePassword_(token, oldPw, newPw) {
  const sh = getSheet_("Admins");
  const row = findRow_(sh, token, 3);
  if (row < 0) return "অনুমতি নেই";
  if (String(sh.getRange(row, 2).getValue()) !== hashPw_(oldPw)) return "বর্তমান পাসওয়ার্ড ভুল।";
  sh.getRange(row, 2).setValue(hashPw_(newPw));
  return "";
}


/* ---- একাধিক অ্যাডমিন ---- */
function listAdmins_(token) {
  const mine = findRow_(getSheet_("Admins"), token, 3);
  return sheetObjects_(getSheet_("Admins")).map(function (a) { return { username: String(a.username), me: a._row === mine }; });
}

function addAdmin_(username, password) {
  username = String(username || "").trim();
  if (username.length < 3) return "ইউজারনেম কমপক্ষে ৩ অক্ষরের হতে হবে";
  if (String(password || "").length < 6) return "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে";
  const sh = getSheet_("Admins");
  const exists = sheetObjects_(sh).some(function (a) { return String(a.username).toLowerCase() === username.toLowerCase(); });
  if (exists) return "এই ইউজারনেম আগে থেকেই আছে";
  sh.appendRow([username, hashPw_(password), ""]);
  return "";
}

function deleteAdmin_(token, username) {
  const sh = getSheet_("Admins");
  const list = sheetObjects_(sh);
  if (list.length <= 1) return "শেষ অ্যাডমিনকে মোছা যাবে না";
  const mine = findRow_(sh, token, 3);
  const target = list.filter(function (a) { return String(a.username) === String(username); })[0];
  if (!target) return "অ্যাডমিন পাওয়া যায়নি";
  if (target._row === mine) return "নিজের অ্যাকাউন্ট নিজে মোছা যাবে না";
  const old = String(target.token || "");
  if (old) cacheDrop_(["adm_" + old]);
  sh.deleteRow(target._row);
  return "";
}

/* =====================================================================
 * রেজিস্ট্রেশন ও শিক্ষার্থী অথ
 * ===================================================================== */

function regFromRow_(o) {
  return {
    id: o.id, name: o.name, nameEn: String(o.nameEn || ""), className: o.className, institution: o.institution, institutionEn: String(o.institutionEn || ""), whatsapp: normPhone_(o.whatsapp), division: o.division,
    phone: normPhone_(o.phone), email: String(o.email || ""), status: o.status || "pending", note: o.note || "",
    _row: o._row,
  };
}

const CLASS_LIST = ["প্রথম", "দ্বিতীয়", "তৃতীয়", "চতুর্থ", "পঞ্চম", "ষষ্ঠ", "সপ্তম", "অষ্টম", "নবম", "দশম", "একাদশ", "দ্বাদশ", "স্নাতক (অনার্স/ডিগ্রি)", "স্নাতকোত্তর", "অন্যান্য"];
const DIVISION_LIST = ["ঢাকা", "চট্টগ্রাম", "রাজশাহী", "খুলনা", "বরিশাল", "সিলেট", "রংপুর", "ময়মনসিংহ", "কুমিল্লা"];

/** বাংলা নাম: শুধু বাংলা অক্ষর/কার-চিহ্ন/হসন্ত (ZWJ, ZWNJ সহ), স্পেস, ডট (মো.) ও হাইফেন। ইংরেজি অক্ষর, সংখ্যা ও অন্য চিহ্ন একদম নয়। */
const BN_NAME_RE = /^[\u0985-\u09B9\u09CE\u09DC-\u09DF\u09E0-\u09E1][\u0981-\u09E3\u200C\u200D .\-]*$/;
const EN_NAME_RE = /^[A-Za-z][A-Za-z .'\-]{1,79}$/;

/** নাম দুটো ঠিক থাকলে "", নইলে বাংলায় ভুলের বার্তা */
function namesError_(name, nameEn) {
  if (name.length < 2) return "নাম খুব ছোট";
  if (!BN_NAME_RE.test(name) || !/[\u0985-\u09B9\u09CE\u09DC-\u09DF]/.test(name)) {
    return "‘শিক্ষার্থীর নাম (বাংলায়)’ ঘরে শুধু বাংলা অক্ষরে নাম লিখুন — ইংরেজি অক্ষর, সংখ্যা বা অন্য চিহ্ন চলবে না";
  }
  if (!EN_NAME_RE.test(nameEn)) return "‘Student’s Name (in English)’ ঘরে ইংরেজি অক্ষরে নাম লিখুন (শুধু ইংরেজি অক্ষর, স্পেস, ডট ও হাইফেন)";
  return "";
}

const INST_EN_RE = /^[A-Za-z0-9][A-Za-z0-9 .,'&()\/\-]{1,119}$/;

function registerStudent_(d) {
  const dl = regDeadlineMs_();
  if (dl && Date.now() > dl) return "নিবন্ধনের সময়সীমা শেষ হয়ে গেছে। আর নতুন নিবন্ধন গ্রহণ করা হচ্ছে না।";
  const sh = getSheet_("Registrations");
  const name = safeText_(d.name, 80);
  const nameEn = safeText_(d.nameEn, 80);
  const institution = safeText_(d.institution, 120);
  const institutionEn = safeText_(d.institutionEn, 120);
  const whatsapp = d.whatsapp ? normPhone_(d.whatsapp) : "";
  if (whatsapp && !/^01[0-9]{9}$/.test(whatsapp)) return "WhatsApp নম্বর সঠিক নয় (01XXXXXXXXX) — না থাকলে ঘরটি ফাঁকা রাখুন";
  const phone = normPhone_(d.phone);
  const email = String(d.email || "").trim().toLowerCase();
  const bkash = normPhone_(d.bkashSender);
  const trx = safeText_(d.transactionId, 40).replace(/\s/g, "");
  if (name.length < 2 || institution.length < 2 || !d.password) return "প্রয়োজনীয় তথ্য অনুপস্থিত বা খুব ছোট";
  const nameErr = namesError_(name, nameEn);
  if (nameErr) return nameErr;
  if (!INST_EN_RE.test(institutionEn)) return "‘Institution Name (in English)’ ঘরে প্রতিষ্ঠানের নাম ইংরেজিতে লিখুন (ইংরেজি অক্ষর, সংখ্যা, স্পেস ও . , & ( ) - / চলবে)";
  if (CLASS_LIST.indexOf(d.className) < 0) return "শ্রেণি ঠিক নেই";
  if (d.division && DIVISION_LIST.indexOf(d.division) < 0) return "বিভাগ ঠিক নেই";
  if (!/^01[0-9]{9}$/.test(phone)) return "সঠিক মোবাইল নম্বর দিন (০১ দিয়ে শুরু, ১১ ডিজিট)";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 100) return "সঠিক ইমেইল দিন";
  if (!/^01[0-9]{9}$/.test(bkash)) return "বিকাশ নম্বর সঠিক নয়";
  if (!/^[A-Za-z0-9_\-]{4,40}$/.test(trx)) return "ট্রানজেকশন আইডি সঠিক নয় (শুধু ইংরেজি অক্ষর-সংখ্যা)";
  if (String(d.password).length < 4 || String(d.password).length > 64) return "পাসওয়ার্ড ৪ থেকে ৬৪ অক্ষরের হতে হবে";
  const all = sheetObjects_(sh);
  for (let i = 0; i < all.length; i++) {
    if (normPhone_(all[i].phone) === phone || String(all[i].email).trim().toLowerCase() === email) {
      return "এই মোবাইল নম্বর বা ইমেইল দিয়ে ইতিমধ্যে নিবন্ধন করা আছে। একই তথ্য দিয়ে দ্বিতীয়বার নিবন্ধন করা যাবে না।";
    }
  }
  const obj = {
    id: uuid_(), name: name, nameEn: nameEn, className: d.className, institution: institution, institutionEn: institutionEn, whatsapp: whatsapp, division: d.division || "",
    phone: phone, email: email, password: hashPw_(d.password), bkashSender: bkash,
    transactionId: trx, status: "pending", note: "", createdAt: new Date().toISOString(), studentToken: "",
  };
  appendByHeaders_(sh, obj);
  notifyRegistered_(obj);
  return "";
}

/** শিক্ষার্থী নিজে পরে প্রোফাইল শুধরে নিতে পারে: নাম (বাংলা/ইংরেজি), শ্রেণি, প্রতিষ্ঠান, বিভাগ।
 *  মোবাইল ও ইমেইল বদলানো যায় না (লগইন ও পেমেন্ট যাচাইয়ের পরিচয়)। পরীক্ষা চলাকালীন বদল বন্ধ। */
function updateProfile_(reg, token, d) {
  const name = safeText_(d.name, 80);
  const nameEn = safeText_(d.nameEn, 80);
  const institution = safeText_(d.institution, 120);
  const institutionEn = safeText_(d.institutionEn, 120);
  const whatsapp = d.whatsapp ? normPhone_(d.whatsapp) : "";
  if (whatsapp && !/^01[0-9]{9}$/.test(whatsapp)) return { error: "WhatsApp নম্বর সঠিক নয় (01XXXXXXXXX)" };
  const division = String(d.division || "");
  const nameErr = namesError_(name, nameEn);
  if (nameErr) return { error: nameErr };
  if (institution.length < 2) return { error: "প্রতিষ্ঠানের নাম লিখুন" };
  if (!INST_EN_RE.test(institutionEn)) return { error: "‘Institution Name (in English)’ ঘরে প্রতিষ্ঠানের নাম ইংরেজিতে লিখুন" };
  if (CLASS_LIST.indexOf(d.className) < 0) return { error: "শ্রেণি ঠিক নেই" };
  if (division && DIVISION_LIST.indexOf(division) < 0) return { error: "বিভাগ ঠিক নেই" };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const mine = attemptsForReg_(reg.id);
    if (mine.some(function (c) { return c.a.status === "in_progress"; })) {
      return { error: "পরীক্ষা চলাকালীন প্রোফাইল বদলানো যাবে না। পরীক্ষা শেষ হলে আবার চেষ্টা করুন।" };
    }
    const sh = getSheet_("Registrations");
    ensureHeaders_(sh, REG_HEADERS);
    const hs = headers_(sh);
    const row = findRow_(sh, reg.id, 1);
    if (row < 0) return { error: "নিবন্ধন পাওয়া যায়নি" };
    const old = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
    const nu = { name: name, nameEn: nameEn, className: d.className, institution: institution, institutionEn: institutionEn, whatsapp: whatsapp, division: division };
    Object.keys(nu).forEach(function (k) {
      const c = hs.indexOf(k) + 1;
      if (c > 0) sh.getRange(row, c).setNumberFormat("@").setValue(nu[k]);
    });
    // এই শিক্ষার্থীর আগের অংশগ্রহণ-রেকর্ডেও নতুন নাম/শ্রেণি/প্রতিষ্ঠান বসে — ফলাফল ও সনদ একই তথ্য দেখায়
    if (mine.length) {
      const ash = getSheet_("Attempts");
      mine.forEach(function (c) {
        ["name", "className", "institution"].forEach(function (k) {
          const col = c.hs.indexOf(k) + 1;
          if (col > 0) ash.getRange(c.row, col).setNumberFormat("@").setValue(nu[k]);
        });
      });
    }
    cacheDrop_(["st_" + token]);
    const changed = Object.keys(nu).filter(function (k) { return String(old[k] || "") !== String(nu[k]); });
    if (changed.length) {
      audit_("শিক্ষার্থী: " + String(old.name || "").slice(0, 40), "প্রোফাইল বদল", changed.join(", ") + " — " + String(old.email || ""));
    }
    return { profile: { name: name, nameEn: nameEn, className: nu.className, institution: institution, institutionEn: institutionEn, whatsapp: whatsapp, division: division } };
  } finally {
    lock.releaseLock();
  }
}

function findRegByContact_(phone, email) {
  const p = normPhone_(phone);
  const e = String(email || "").trim().toLowerCase();
  if (!p || !e) return null;
  const all = sheetObjects_(getSheet_("Registrations"));
  for (let i = 0; i < all.length; i++) {
    if (normPhone_(all[i].phone) === p && String(all[i].email).trim().toLowerCase() === e) return all[i];
  }
  return null;
}

function studentLogin_(email, password) {
  const sh = getSheet_("Registrations");
  const hs = headers_(sh);
  const row = findRow_(sh, String(email || "").trim(), hs.indexOf("email") + 1);
  if (row < 0) return null;
  const o = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
  if (String(o.password) !== hashPw_(password)) return null;
  const old = String(o.studentToken || "");
  if (old) cacheDrop_(["st_" + old]);
  const token = uuid_();
  sh.getRange(row, hs.indexOf("studentToken") + 1).setValue(token);
  return token;
}

/** টোকেন → শিক্ষার্থী। fresh=true হলে ক্যাশ ছাড়া সরাসরি শিট থেকে (কনফার্ম স্ট্যাটাস নিশ্চিত করতে) */
function studentAuth_(token, fresh) {
  if (!token) return null;
  if (!fresh) {
    const c = cacheGet_("st_" + token);
    if (c) return c;
  }
  const sh = getSheet_("Registrations");
  const hs = headers_(sh);
  const row = findRow_(sh, token, hs.indexOf("studentToken") + 1);
  if (row < 0) return null;
  const reg = regFromRow_(Object.assign(rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]), { _row: row }));
  cachePut_("st_" + token, reg, 20);
  return reg;
}


/* ---- পাসওয়ার্ড রিসেট (ইমেইলে ৬ ডিজিটের কোড + লিংক) ---- */
const RESET_TTL_MS = 15 * 60000;
const RESET_COOLDOWN_MS = 60000;
const RESET_MAX_TRIES = 5;

function regByEmail_(email) {
  const sh = getSheet_("Registrations");
  ensureHeaders_(sh, REG_HEADERS); // পুরনো শিটে নতুন কলাম না থাকলে যোগ করে নেয়
  const hs = headers_(sh);
  const row = findRow_(sh, String(email || "").trim(), hs.indexOf("email") + 1);
  if (row < 0) return null;
  return { sh: sh, hs: hs, row: row, o: rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]) };
}

function resetCodeHash_(code, email) {
  return hashPw_(String(code) + "|" + String(email).trim().toLowerCase() + "|reset");
}

function resetCodeMail_(reg, code) {
  const site = String(getSettings_().siteUrl || "").replace(/\/$/, "");
  const link = site
    ? '<p><a href="' + site + "/student/forgot?email=" + encodeURIComponent(reg.email) + "&code=" + code + '" style="background:#d81b60;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:bold">পাসওয়ার্ড বদলাতে এখানে ক্লিক করুন</a></p>'
    : "";
  return mailLayout_("পাসওয়ার্ড রিসেট", [
    "প্রিয় " + escHtml_(reg.name) + ", আপনার পাসওয়ার্ড রিসেটের কোড:",
    '<span style="display:block;font-size:32px;letter-spacing:8px;font-weight:bold;color:#151a4f;background:#fcf7ec;border:2px dashed #f4b52e;padding:12px;text-align:center;border-radius:8px">' + code + "</span>",
    "কোডটি <b>১৫ মিনিট</b> পর্যন্ত চালু থাকবে। সাইটে কোডটি ও নতুন পাসওয়ার্ড দিন" + (site ? ", অথবা নিচের বাটনে ক্লিক করুন" : "") + "।",
    link,
    "<small>আপনি যদি পাসওয়ার্ড রিসেটের অনুরোধ না করে থাকেন, এই ইমেইলটি উপেক্ষা করুন — আপনার পাসওয়ার্ড বদলাবে না। কাউকে এই কোড দেবেন না।</small>",
  ], false);
}

/** ধাপ ১: ইমেইলে কোড পাঠানো। ইমেইল নিবন্ধিত কিনা সেটা বাইরে ফাঁস করা হয় না। */
function requestPasswordReset_(email) {
  email = String(email || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "সঠিক ইমেইল দিন" };
  // পুরো সাইটজুড়ে অপব্যবহার ঠেকাতে: ১০ মিনিটে সর্বোচ্চ ৪০টি অনুরোধ
  const gk = "rs_global";
  const g = cacheGet_(gk) || { n: 0 };
  if (g.n >= 40) return { error: "এখন অনেক অনুরোধ আসছে — কয়েক মিনিট পরে আবার চেষ্টা করুন।" };
  cachePut_(gk, { n: g.n + 1 }, 600);

  const r = regByEmail_(email);
  if (!r) return { sent: true }; // ইচ্ছাকৃতভাবে একই উত্তর
  const now = Date.now();
  if (+r.o.resetSentAt && now - +r.o.resetSentAt < RESET_COOLDOWN_MS) return { sent: true, wait: true };

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const set = function (k, v) { r.sh.getRange(r.row, r.hs.indexOf(k) + 1).setValue(v); };
  set("resetHash", resetCodeHash_(code, r.o.email));
  set("resetExpires", now + RESET_TTL_MS);
  set("resetTries", 0);
  set("resetSentAt", now);
  const ok = sendMailSafe_(r.o.email, "নববর্ষ কুইজ-২০২৭ — পাসওয়ার্ড রিসেট কোড", resetCodeMail_(r.o, code));
  if (!ok) return { error: "ইমেইল পাঠানো যাচ্ছে না — কিছুক্ষণ পরে আবার চেষ্টা করুন বা আয়োজকদের জানান।" };
  return { sent: true };
}

/** ধাপ ২: কোড মিলিয়ে নতুন পাসওয়ার্ড বসানো */
function confirmPasswordReset_(email, code, newPassword) {
  const BAD = { error: "কোডটি ভুল বা মেয়াদ শেষ। আবার কোড চেয়ে নিন।" };
  if (String(newPassword || "").length < 4) return { error: "পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে" };
  const r = regByEmail_(email);
  if (!r || !r.o.resetHash) return BAD;
  const now = Date.now();
  const tries = +r.o.resetTries || 0;
  if (now > +r.o.resetExpires || tries >= RESET_MAX_TRIES) return BAD;
  const set = function (k, v) { r.sh.getRange(r.row, r.hs.indexOf(k) + 1).setValue(v); };
  if (String(r.o.resetHash) !== resetCodeHash_(String(code || "").trim(), r.o.email)) {
    set("resetTries", tries + 1);
    return { error: "কোড মেলেনি" + (tries + 1 >= RESET_MAX_TRIES ? " — অনেকবার ভুল হয়েছে, আবার নতুন কোড চেয়ে নিন।" : " (আর " + (RESET_MAX_TRIES - tries - 1) + " বার চেষ্টা করা যাবে)।") };
  }
  set("password", hashPw_(newPassword));
  set("resetHash", "");
  set("resetExpires", "");
  set("resetTries", 0);
  const old = String(r.o.studentToken || "");
  if (old) cacheDrop_(["st_" + old]);
  set("studentToken", ""); // সব চালু সেশন বন্ধ
  sendMailSafe_(r.o.email, "নববর্ষ কুইজ-২০২৭ — আপনার পাসওয়ার্ড বদলানো হয়েছে", mailLayout_("পাসওয়ার্ড বদলানো হয়েছে ✓", [
    "প্রিয় " + escHtml_(r.o.name) + ", আপনার পাসওয়ার্ড সফলভাবে বদলানো হয়েছে। নতুন পাসওয়ার্ড দিয়ে এখন লগইন করুন।",
    "<small>এটা আপনি না করে থাকলে এখনই আয়োজকদের জানান।</small>",
  ], true));
  return {};
}

/* =====================================================================
 * নোটিশ ও যোগাযোগ
 * ===================================================================== */

function listActiveNotices_() {
  return sheetObjects_(getSheet_("Notices"))
    .filter(function (n) { return isTrue_(n.active); })
    .reverse()
    .slice(0, 5)
    .map(function (n) { return { id: n.id, message: n.message }; });
}

/* =====================================================================
 * প্রশ্ন ব্যাংক
 * ===================================================================== */

function questionFromRow_(o) {
  const opts = pj_(o.optionsJson, []);
  return {
    id: o.id, text: String(o.text || ""), imageUrl: String(o.imageUrl || ""), options: opts,
    correct: +o.correct || 0, active: isTrue_(o.active), fixedOrder: isTrue_(o.fixedOrder),
  };
}

function allQuestions_() {
  return sheetObjects_(getSheet_("Questions")).map(questionFromRow_);
}

function questionMap_() {
  const m = {};
  allQuestions_().forEach(function (q) { m[q.id] = q; });
  return m;
}

function getImageFolder_() {
  const it = DriveApp.getFoldersByName(IMAGE_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(IMAGE_FOLDER);
}

function uploadImage_(dataUrl) {
  const m = /^data:(.+?);base64,(.+)$/.exec(String(dataUrl || ""));
  if (!m) throw new Error("ছবির ফরম্যাট ঠিক নেই");
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], "q_" + Date.now() + ".jpg");
  const file = getImageFolder_().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return "https://lh3.googleusercontent.com/d/" + file.getId();
}

function validateQuestion_(q) {
  const opts = (q.options || []).map(function (o) { return String(o || "").trim(); });
  if (!String(q.text || "").trim() && !q.imageData && !q.imageUrl) return "প্রশ্নের লেখা বা ছবি দিন";
  if (opts.filter(Boolean).length < 2 || opts.length > 6) return "২ থেকে ৬টি অপশন দিন";
  if (+q.correct < 0 || +q.correct >= opts.length || !opts[+q.correct]) return "সঠিক উত্তর ঠিক করে বাছুন";
  return "";
}

function saveQuestion_(q) {
  const err = validateQuestion_(q);
  if (err) return { error: err };
  const sh = getSheet_("Questions");
  let imageUrl = String(q.imageUrl || "");
  if (q.removeImage) imageUrl = "";
  if (q.imageData) imageUrl = uploadImage_(q.imageData);
  // ফাঁকা অপশন বাদ দিলে সঠিক উত্তরের সূচক সরে যায় — তাই সূচক নতুন করে হিসাব
  const rawOpts = q.options.map(function (o) { return String(o || "").trim(); });
  const opts = [];
  let correct = 0;
  rawOpts.forEach(function (o, i) {
    if (!o) return;
    if (i === +q.correct) correct = opts.length;
    opts.push(o);
  });
  const obj = {
    id: q.id || uuid_(), text: String(q.text || "").trim(), imageUrl: imageUrl, optionsJson: JSON.stringify(opts),
    correct: correct, active: q.active === false ? "FALSE" : "TRUE", fixedOrder: q.fixedOrder ? "TRUE" : "FALSE", createdAt: new Date().toISOString(),
  };
  const row = q.id ? findRow_(sh, q.id) : -1;
  if (row > 0) {
    const hs = headers_(sh);
    const old = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
    obj.createdAt = old.createdAt || obj.createdAt;
    writeRow_(sh, row, hs, obj);
  } else appendByHeaders_(sh, obj);
  return { id: obj.id };
}

/* =====================================================================
 * কুইজ
 * ===================================================================== */

function quizFromRow_(o) {
  const ew = parseInt(o.entryWindowMin, 10);
  const mt = parseInt(o.maxTabSwitches, 10);
  return {
    id: o.id, title: String(o.title || ""), startAt: toIso_(o.startAt),
    durationMin: +o.durationMin || 10, questionCount: +o.questionCount || 1, marksPerQuestion: +o.marksPerQuestion || 1,
    negative: isTrue_(o.negative), negativePct: Math.round(NEGATIVE_FRACTION * 100),
    entryWindowMin: isNaN(ew) ? 10 : ew, maxTabSwitches: isNaN(mt) || mt < 1 ? 3 : mt,
    rules: String(o.rules || ""), status: o.status || "draft", mailSentAt: o.mailSentAt ? toIso_(o.mailSentAt) : "",
    remindMailedAt: o.remindMailedAt ? toIso_(o.remindMailedAt) : "", resultPublished: isTrue_(o.resultPublished), resultMailedAt: o.resultMailedAt ? toIso_(o.resultMailedAt) : "", resultMailNext: parseInt(o.resultMailNext, 10) || 0,
    certAuto: isTrue_(o.certAuto), certMailedAt: o.certMailedAt ? toIso_(o.certMailedAt) : "", certMailNext: parseInt(o.certMailNext, 10) || 0, certPublished: isTrue_(o.certPublished), certWinners: isNaN(parseInt(o.certWinners, 10)) ? 3 : Math.max(0, parseInt(o.certWinners, 10)), certSigners: pj_(o.certSigners, []),
    titleEn: String(o.titleEn || ""), certLang: String(o.certLang) === "en" ? "en" : "bn", vivaLink: String(o.vivaLink || ""), vivaAt: String(o.vivaAt || ""), vivaNote: String(o.vivaNote || ""), vivaSlots: pj_(o.vivaSlots, []), feedbackOpen: isTrue_(o.feedbackOpen), feedbackQs: pj_(o.feedbackQs, []),
    perQuestionSec: Math.max(0, parseInt(o.perQuestionSec, 10) || 0), forceFs: o.forceFs === "" || o.forceFs === undefined ? true : isTrue_(o.forceFs),
  };
}

function allQuizzes_() {
  return sheetObjects_(getSheet_("Quizzes")).map(quizFromRow_);
}

function quizById_(id) {
  const sh = getSheet_("Quizzes");
  const row = findRow_(sh, id);
  if (row < 0) return null;
  const hs = headers_(sh);
  return quizFromRow_(rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]));
}

function saveQuiz_(b) {
  const sh = getSheet_("Quizzes");
  const startMs = new Date(b.startAt).getTime();
  if (!b.title || isNaN(startMs)) return { error: "কুইজের নাম ও সঠিক তারিখ-সময় দিন" };
  const active = allQuestions_().filter(function (q) { return q.active; }).length;
  if (+b.questionCount < 1) return { error: "প্রশ্নসংখ্যা কমপক্ষে ১ হতে হবে" };
  if (+b.questionCount > active) return { error: "প্রশ্ন ব্যাংকে সক্রিয় প্রশ্ন আছে মাত্র " + active + "টি" };
  if (+b.durationMin < 1) return { error: "সময়কাল কমপক্ষে ১ মিনিট হতে হবে" };
  const perQ = Math.floor(+b.perQuestionSec || 0);
  if (perQ !== 0 && (perQ < 5 || perQ > 600)) return { error: "প্রশ্ন-ভিত্তিক সময় ০ (বন্ধ) অথবা ৫ থেকে ৬০০ সেকেন্ডের মধ্যে দিন" };
  const obj = {
    id: b.id || uuid_(), title: String(b.title).trim(), titleEn: String(b.titleEn || "").trim().slice(0, 120), certLang: "bn", vivaLink: "", vivaAt: "", vivaNote: "", vivaSlots: "[]", feedbackOpen: "FALSE", feedbackQs: "[]", startAt: new Date(startMs).toISOString().replace("Z", "+00:00"),
    durationMin: perQ > 0 ? Math.max(1, Math.ceil(+b.questionCount * perQ / 60)) : +b.durationMin, questionCount: +b.questionCount, marksPerQuestion: +b.marksPerQuestion || 1,
    perQuestionSec: perQ, forceFs: b.forceFs === false ? "FALSE" : "TRUE",
    negative: b.negative ? "TRUE" : "FALSE", entryWindowMin: Math.max(0, +b.entryWindowMin || 0), maxTabSwitches: Math.max(1, +b.maxTabSwitches || 3),
    rules: String(b.rules || ""), status: b.status === "published" ? "published" : "draft", mailSentAt: "", createdAt: new Date().toISOString(),
    certPublished: "FALSE", certWinners: 3, certSigners: "[]", certAuto: "FALSE", certMailedAt: "", certMailNext: 0, resultPublished: "FALSE", resultMailedAt: "", resultMailNext: 0, remindMailedAt: "",
  };
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = b.id ? findRow_(sh, b.id) : -1;
  if (row > 0) {
    const hs = headers_(sh);
    const old = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
    obj.mailSentAt = old.mailSentAt || "";
    obj.createdAt = old.createdAt || obj.createdAt;
    obj.certPublished = old.certPublished === "" || old.certPublished === undefined ? "FALSE" : old.certPublished;
    obj.certWinners = old.certWinners === "" || old.certWinners === undefined ? 3 : old.certWinners;
    obj.certSigners = old.certSigners || "[]";
    obj.certAuto = old.certAuto || "FALSE";
    obj.certLang = old.certLang === "en" ? "en" : "bn";
    obj.vivaLink = old.vivaLink || "";
    obj.vivaAt = old.vivaAt || "";
    obj.vivaNote = old.vivaNote || "";
    obj.vivaSlots = JSON.stringify(old.vivaSlots || []);
    obj.feedbackOpen = old.feedbackOpen ? "TRUE" : "FALSE";
    obj.feedbackQs = JSON.stringify(old.feedbackQs || []);
    obj.certMailedAt = old.certMailedAt || "";
    obj.certMailNext = old.certMailNext || 0;
    obj.resultPublished = old.resultPublished || "FALSE";
    obj.resultMailedAt = old.resultMailedAt || "";
    obj.resultMailNext = old.resultMailNext || 0;
    // সময় বদলালে রিমাইন্ডার আবার যাবে; নইলে আগেরটা ধরে রাখা
    obj.remindMailedAt = new Date(old.startAt).getTime() === startMs ? old.remindMailedAt || "" : "";
    writeRow_(sh, row, hs, obj);
  } else appendByHeaders_(sh, obj);
  cacheDrop_(["public_v1"]);
  return { id: obj.id };
}

/* ---- জোরালো শাফল ---- */

/** অপশনের ক্রম: p[প্রদর্শিত-অবস্থান] = মূল-সূচক। সঠিক উত্তরকে targetPos-এ বসায়, বাকিগুলো এলোমেলো;
 *  বেশিরভাগ অপশন যেন নিজের আগের জায়গায় না থাকে (হালকা শাফল ঠেকাতে) সেটা নিশ্চিত করে। */
function makePerm_(n, correct, targetPos, fixedOrder) {
  const id = [];
  for (let i = 0; i < n; i++) id.push(i);
  if (fixedOrder || n < 2) return id;
  const maxFixed = n >= 4 ? 1 : n === 3 ? 1 : 2;
  for (let t = 0; t < 80; t++) {
    const others = shuffle_(id.filter(function (i) { return i !== correct; }));
    const p = [];
    let o = 0, fixed = 0;
    for (let pos = 0; pos < n; pos++) {
      p.push(pos === targetPos ? correct : others[o++]);
      if (p[pos] === pos) fixed++;
    }
    if (fixed <= maxFixed && fixed < n) return p;
  }
  return shuffle_(id);
}

/** প্রশ্ন বাছাই ও ক্রম: ব্যাংক থেকে এলোমেলো count-টি বেছে, ১২টি এলোমেলো ক্রমের মধ্যে ব্যাংকের ক্রম থেকে
 *  সবচেয়ে দূরের ক্রমটি নেয় (পাশাপাশি থাকা প্রশ্ন আলাদা হয়ে যায়)। সঠিক উত্তরের অবস্থান ক-খ-গ-ঘ-তে সমানভাবে ছড়িয়ে দেয়। */
function buildOrder_(pool, count) {
  const n = Math.min(count, pool.length);
  const bankIdx = {};
  pool.forEach(function (q, i) { bankIdx[q.id] = i; });
  const subset = shuffle_(pool).slice(0, n).sort(function (a, b) { return bankIdx[a.id] - bankIdx[b.id]; });

  let best = null, bestScore = -1;
  const tries = n > 3 ? 12 : 1;
  for (let t = 0; t < tries; t++) {
    const cand = shuffle_(subset.map(function (_, i) { return i; }));
    let score = 0;
    for (let pos = 0; pos < n; pos++) {
      score += Math.abs(cand[pos] - pos);
      if (pos < n - 1 && Math.abs(cand[pos + 1] - cand[pos]) === 1) score -= n; // আগে পাশাপাশি ছিল, এখনও আছে — খারাপ
    }
    if (score > bestScore) { bestScore = score; best = cand; }
  }

  const counts = [0, 0, 0, 0, 0, 0];
  return best.map(function (si) {
    const q = subset[si];
    const nOpt = q.options.length;
    let target = q.correct;
    if (!q.fixedOrder) {
      let min = 1e9, picks = [];
      for (let pos = 0; pos < nOpt; pos++) {
        if (counts[pos] < min) { min = counts[pos]; picks = [pos]; } else if (counts[pos] === min) picks.push(pos);
      }
      target = picks[Math.floor(Math.random() * picks.length)];
    }
    const p = makePerm_(nOpt, q.correct, target, q.fixedOrder);
    counts[p.indexOf(q.correct)]++;
    return { q: q.id, p: p };
  });
}

function quizEndMs_(q) {
  return new Date(q.startAt).getTime() + q.entryWindowMin * 60000 + q.durationMin * 60000;
}

/* =====================================================================
 * পরীক্ষার চেষ্টা (Attempts)
 * ===================================================================== */

function loadAttempt_(attemptId) {
  const sh = getSheet_("Attempts");
  const row = findRow_(sh, attemptId);
  if (row < 0) return null;
  const hs = headers_(sh);
  return { row: row, hs: hs, a: rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]) };
}

function saveAttempt_(ctx) {
  writeRow_(getSheet_("Attempts"), ctx.row, ctx.hs, ctx.a);
}

function attemptsForReg_(regId, includeReset) {
  const sh = getSheet_("Attempts");
  const last = sh.getLastRow();
  if (last < 2) return [];
  const hs = headers_(sh);
  const col = hs.indexOf("registrationId") + 1;
  const cells = sh.getRange(2, col, last - 1, 1).createTextFinder(String(regId)).matchEntireCell(true).findAll();
  return cells.map(function (c) {
    const row = c.getRow();
    return { row: row, hs: hs, a: rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]) };
  }).filter(function (c) { return includeReset || c.a.status !== "reset"; });
}

function allAttempts_(quizId) {
  const sh = getSheet_("Attempts");
  const hs = headers_(sh);
  const list = sheetObjects_(sh).filter(function (a) { return a.status !== "reset" && (!quizId || String(a.quizId) === String(quizId)); });
  return { hs: hs, list: list };
}

/** অ্যাডমিন রিসেট করার সময় ‘দেরিতে ঢোকার সুযোগ’ দিলে সেই সময় পর্যন্ত প্রবেশের সময়সীমা শিথিল */
function resetPass_(regId, quizId) {
  const now = Date.now();
  return attemptsForReg_(regId, true).some(function (c) {
    return c.a.status === "reset" && String(c.a.quizId) === String(quizId) && +c.a.resetPassUntil > now;
  });
}

function attemptState_(a) {
  if (!a) return "none";
  if (a.status === "in_progress") return "in_progress";
  if (a.status === "cancelled") return "cancelled";
  return "done";
}

/** একটা চেষ্টার নম্বর হিসাব (সার্ভারে) — qmap: প্রশ্ন-আইডি → প্রশ্ন */
function scoreAttempt_(a, quiz, qmap) {
  const order = pj_(a.orderJson, []);
  const answers = pj_(a.answersJson, {});
  let correct = 0, wrong = 0, unanswered = 0;
  const detail = [];
  order.forEach(function (it) {
    const q = qmap[it.q];
    const ans = answers[it.q];
    if (!ans) {
      unanswered++;
    } else if (q && ans.o === q.correct) {
      correct++;
    } else {
      wrong++;
    }
    detail.push({ it: it, q: q, ans: ans });
  });
  const marks = quiz.marksPerQuestion;
  let score = correct * marks - (quiz.negative ? wrong * marks * NEGATIVE_FRACTION : 0);
  score = Math.round(score * 100) / 100;
  return { correct: correct, wrong: wrong, unanswered: unanswered, score: score, detail: detail };
}

function finalizeAttempt_(ctx, quiz, status, reason, qmap) {
  const a = ctx.a;
  if (a.status !== "in_progress") return;
  const now = Date.now();
  const s = scoreAttempt_(a, quiz, qmap || questionMap_());
  a.status = status;
  if (status === "auto_submitted" && quiz.vivaLink) a.vivaStatus = "pending"; // নিয়ম ভঙ্গে অটো-জমা → ভাইভা
  a.submitReason = reason || "";
  a.submittedAtMs = status === "timeout" ? Math.min(now, +a.deadlineMs) : now;
  a.timeMs = Math.max(0, a.submittedAtMs - +a.startedAtMs);
  a.score = s.score;
  a.correct = s.correct;
  a.wrong = s.wrong;
  a.unanswered = s.unanswered;
  saveAttempt_(ctx);
}

/** সময় পার হয়ে যাওয়া সব চলমান চেষ্টা জমা করে দেয় */
function finalizeExpired_(quizId) {
  const now = Date.now();
  const data = allAttempts_(quizId);
  const due = data.list.filter(function (a) { return a.status === "in_progress" && now > +a.deadlineMs + SUBMIT_GRACE_MS; });
  if (!due.length) return;
  const qmap = questionMap_();
  const quizzes = {};
  due.forEach(function (a) {
    if (!quizzes[a.quizId]) quizzes[a.quizId] = quizById_(a.quizId);
    const quiz = quizzes[a.quizId];
    if (!quiz) return;
    finalizeAttempt_({ row: a._row, hs: data.hs, a: a }, quiz, "timeout", "timeout", qmap);
  });
}

/** ডিভাইস-পরিচিতি (ক্লায়েন্টের হ্যাশ) ও আইপি — শুধু নিরাপদ অক্ষর, ছোট দৈর্ঘ্য */
function cleanFp_(v) { const s = String(v || "").toLowerCase(); return /^[0-9a-f]{8,64}$/.test(s) ? s : ""; }
function cleanIp_(v) { const s = String(v || ""); return /^[0-9a-fA-F:.]{3,45}$/.test(s) ? s : ""; }

/** টেলিমেট্রি: { প্রশ্ন-আইডি: [দেখানো, প্রথম-নড়াচড়া, উত্তর, নড়াচড়ার-সংখ্যা, দেখার-সময়] } — সময়গুলো পরীক্ষা-শুরু থেকে মিলিসেকেন্ডে */
function mergeTele_(a, byQ, incoming) {
  const tele = pj_(a.teleJson, {});
  if (!incoming || typeof incoming !== "object") return tele;
  const num = function (v) { const n = Math.round(+v); return isFinite(n) && n >= 0 && n <= 14400000 ? n : null; };
  Object.keys(incoming).slice(0, 80).forEach(function (qid) {
    if (!byQ[qid] || !Array.isArray(incoming[qid])) return;
    const inc = incoming[qid];
    const cur = tele[qid] || [null, null, null, 0, 0];
    for (let k = 0; k < 3; k++) { const v = num(inc[k]); if (cur[k] === null && v !== null) cur[k] = v; } // প্রথম মানটাই থাকে
    cur[3] = Math.max(cur[3] || 0, Math.min(5000, num(inc[3]) || 0));
    cur[4] = Math.max(cur[4] || 0, num(inc[4]) || 0);
    tele[qid] = cur;
  });
  a.teleJson = JSON.stringify(tele);
  return tele;
}

/** সিঙ্ক/জমার সময় উত্তর ও ইভেন্ট মিলিয়ে নেয় */
function applySync_(ctx, quiz, body, now) {
  const a = ctx.a;
  const order = pj_(a.orderJson, []);
  const answers = pj_(a.answersJson, {});
  const byQ = {};
  const posOf = {};
  order.forEach(function (it, i) { byQ[it.q] = it; posOf[it.q] = i; });
  const tele = mergeTele_(a, byQ, body.tele);
  const newFp = cleanFp_(body.fp);
  if (newFp) {
    if (a.fp && String(a.fp) !== newFp) {
      const evx = pj_(a.eventsJson, []);
      evx.push({ t: now, type: "devchg", detail: "ডিভাইস বদল" });
      a.eventsJson = JSON.stringify(evx.slice(-120));
    }
    a.fp = newFp;
  }
  if (cleanIp_(body.ip)) a.ip = cleanIp_(body.ip);
  if (body.qStartMs !== undefined && isFinite(+body.qStartMs)) a.qStartMs = Math.min(now + 5000, Math.max(+a.startedAtMs, +body.qStartMs));

  const lateEvents = [];
  if (now <= +a.deadlineMs + SUBMIT_GRACE_MS) {
    const incoming = body.answers || {};
    const perQ = quiz.perQuestionSec > 0 ? quiz.perQuestionSec * 1000 : 0;
    Object.keys(incoming).forEach(function (qid) {
      if (answers[qid] || !byQ[qid]) return; // একবার দেওয়া উত্তর বদলানো যাবে না
      const d = parseInt(incoming[qid], 10);
      const perm = byQ[qid].p;
      if (isNaN(d) || d < 0 || d >= perm.length) return;
      if (perQ) {
        // প্রশ্ন-ভিত্তিক সময়: k-তম প্রশ্নের উত্তর শুরু + (k+১)×সময় পর্যন্তই গ্রহণযোগ্য (ছোট নেটওয়ার্ক-ছাড় সহ)
        const end = +a.startedAtMs + (posOf[qid] + 1) * perQ;
        const grace = (syncSeconds_() + 4) * 1000;
        const tl = tele[qid];
        const byArrival = now <= end + grace;
        const byClock = tl && tl[2] !== null && +a.startedAtMs + tl[2] <= end + 1500 && now <= end + 60000; // দেরিতে পৌঁছালেও উত্তর সময়মতো দেওয়া হলে
        if (!byArrival && !byClock) { lateEvents.push(posOf[qid] + 1); return; }
      }
      answers[qid] = { d: d, o: perm[d], t: now };
    });
  }
  if (lateEvents.length) {
    const evl = pj_(a.eventsJson, []);
    lateEvents.forEach(function (n) { evl.push({ t: now, type: "late", detail: "প্রশ্ন " + n }); });
    a.eventsJson = JSON.stringify(evl.slice(-120));
  }
  a.answersJson = JSON.stringify(answers);
  a.answered = Object.keys(answers).length;

  const events = pj_(a.eventsJson, []);
  (body.events || []).slice(0, 40).forEach(function (ev) {
    const type = String(ev.type || "");
    const t = typeof ev.t === "number" && Math.abs(ev.t - now) < 3600000 ? ev.t : now;
    if (EVENT_COUNTERS[type]) a[EVENT_COUNTERS[type]] = (+a[EVENT_COUNTERS[type]] || 0) + 1;
    events.push({ t: t, type: type.slice(0, 20), detail: String(ev.detail || "").slice(0, 40) });
  });
  a.eventsJson = JSON.stringify(events.slice(-120));
  a.lastSeenMs = now;
  if (body.currentIndex !== undefined) a.currentIndex = Math.max(0, parseInt(body.currentIndex, 10) || 0);
  return +a.tab >= quiz.maxTabSwitches;
}

function buildQuestionsForClient_(order, qmap) {
  const out = [];
  order.forEach(function (it) {
    const q = qmap[it.q];
    if (!q) return;
    out.push({ id: q.id, text: q.text, imageUrl: q.imageUrl, options: it.p.map(function (i) { return q.options[i]; }) });
  });
  return out;
}

function answersForClient_(a) {
  const ans = pj_(a.answersJson, {});
  const out = {};
  Object.keys(ans).forEach(function (k) { out[k] = ans[k].d; });
  return out;
}

/* ---------- শিক্ষার্থীর কাজ ---------- */

/** পোর্টালে ‘মতামত দিন’ বাটনের অবস্থা: null (দেখাবে না) বা { done } */
function feedbackStateFor_(q, reg, a) {
  if (!q.feedbackOpen || !q.feedbackQs.length || !a || a.status === "in_progress") return null;
  const sh = feedbackSheet_();
  return { done: findRow_(sh, q.id + "|" + reg.id, 1) > 0 };
}

/** শিক্ষার্থীর পোর্টালে ভাইভা-কার্ডের তথ্য (শুধু বাতিল/অটো-জমা ও ভাইভার ধাপে থাকলে) */
function vivaCardFor_(q, a) {
  if (!a || !q.vivaLink) return null;
  const v = String(a.vivaStatus || "");
  if (!v || (a.status !== "cancelled" && a.status !== "auto_submitted")) return null;
  const sl = slotFor_(q, a);
  return { status: v, reason: a.status, link: v === "pending" && sl ? sl.link : "", at: sl ? sl.at : "", waitingSlot: !sl, note: q.vivaNote, score: v === "done" ? +a.vivaScore || 0 : null };
}

function studentMe_(reg) {
  const now = Date.now();
  const everyAttempt = attemptsForReg_(reg.id, true);
  const mine = everyAttempt.filter(function (c) { return c.a.status !== "reset"; });
  const passByQuiz = {}; // রিসেটের পর দেরিতে ঢোকার সুযোগ আছে কি
  everyAttempt.forEach(function (c) { if (c.a.status === "reset" && +c.a.resetPassUntil > Date.now()) passByQuiz[c.a.quizId] = true; });
  const byQuiz = {};
  mine.forEach(function (c) { byQuiz[c.a.quizId] = c.a; });
  const quizzes = allQuizzes_()
    .filter(function (q) {
      if (q.status !== "published") return false;
      const start = new Date(q.startAt).getTime();
      return now <= quizEndMs_(q) + 3600000 || (byQuiz[q.id] && now - start < 3 * 86400000) || (byQuiz[q.id] && String(byQuiz[q.id].vivaStatus) === "pending");
    })
    .sort(function (a, b) { return new Date(a.startAt) - new Date(b.startAt); })
    .map(function (q) {
      return {
        id: q.id, title: q.title, startAt: q.startAt, durationMin: q.durationMin, questionCount: q.questionCount,
        entryWindowMin: q.entryWindowMin, myState: attemptState_(byQuiz[q.id]),
        feedback: feedbackStateFor_(q, reg, byQuiz[q.id]),
        resetPass: !!passByQuiz[q.id],
        viva: vivaCardFor_(q, byQuiz[q.id]),
      };
    });
  const certs = [];
  allQuizzes_().forEach(function (q) {
    const a = byQuiz[q.id];
    if (!q.certPublished || !a || !isDone_(a)) return;
    certs.push({ quizId: q.id, title: q.title, startAt: q.startAt, winnerRank: q.certWinners ? winnersMap_(q, false)[a.id] || 0 : 0 });
  });
  const results = [];
  allQuizzes_().forEach(function (q) {
    const a = byQuiz[q.id];
    if (!q.resultPublished || !a || !isDone_(a)) return;
    results.push(Object.assign({ quizId: q.id, title: q.title, startAt: q.startAt, negative: q.negative, negativePct: q.negativePct }, resultOf_(a, q)));
  });
  return {
    serverNow: now,
    certs: certs,
    results: results,
    profile: { name: reg.name, nameEn: String(reg.nameEn || ""), className: reg.className, institution: reg.institution, institutionEn: String(reg.institutionEn || ""), whatsapp: String(reg.whatsapp || ""), division: String(reg.division || ""), status: reg.status, note: reg.note },
    notices: listActiveNotices_(),
    quizzes: quizzes,
  };
}

/** শিক্ষার্থীকে কুইজের তথ্য দেখানোর সময় ভাইভার লিংক লুকানো (শুধু বাতিল/অটো-জমা হওয়া নিজের জন্য খোলা) */
function studentQuizView_(quiz, a) {
  const q = Object.assign({}, quiz);
  const mine = a && (a.status === "cancelled" || a.status === "auto_submitted") && String(a.vivaStatus || "") !== "";
  delete q.vivaSlots;
  delete q.feedbackQs;
  if (!mine) { delete q.vivaLink; delete q.vivaAt; delete q.vivaNote; }
  return q;
}

function quizInfo_(reg, quizId) {
  const quiz = quizById_(quizId);
  if (!quiz || quiz.status !== "published") return { error: "কুইজটি পাওয়া যায়নি।" };
  const mine = attemptsForReg_(reg.id).filter(function (c) { return String(c.a.quizId) === String(quizId); })[0];
  const can = reg.status === "confirmed";
  return {
    serverNow: Date.now(),
    quiz: studentQuizView_(quiz, mine && mine.a),
    myState: attemptState_(mine && mine.a),
    resetPass: resetPass_(reg.id, quiz.id),
    canParticipate: can,
    blockMessage: can ? "" : reg.status === "rejected" ? "আপনার নিবন্ধন রিজেক্ট করা হয়েছে, তাই অংশ নেওয়া যাবে না।" : "আপনার নিবন্ধন এখনো কনফার্ম হয়নি, তাই অংশ নেওয়া যাবে না।",
  };
}

function startQuiz_(reg, quizId, meta) {
  meta = meta || {};
  if (reg.status !== "confirmed") return { error: "আপনার নিবন্ধন কনফার্ম না হওয়ায় অংশ নেওয়া যাবে না।", code: "NOT_CONFIRMED" };
  const quiz = quizById_(quizId);
  if (!quiz || quiz.status !== "published") return { error: "কুইজটি পাওয়া যায়নি।", code: "NOT_FOUND" };
  const now = Date.now();
  const startMs = new Date(quiz.startAt).getTime();
  if (now < startMs) return { error: "কুইজ এখনো শুরু হয়নি।", code: "NOT_STARTED" };

  const qmap = questionMap_();
  let ctx = attemptsForReg_(reg.id).filter(function (c) { return String(c.a.quizId) === String(quizId); })[0];

  if (ctx) {
    const st = ctx.a.status;
    if (st === "cancelled") return { error: "আপনার পরীক্ষা বাতিল করা হয়েছে।", code: "CANCELLED" };
    if (st !== "in_progress") return { error: "আপনি ইতিমধ্যে এই কুইজে অংশ নিয়েছেন।", code: "DONE" };
    if (now > +ctx.a.deadlineMs + SUBMIT_GRACE_MS) {
      finalizeAttempt_(ctx, quiz, "timeout", "timeout", qmap);
      return { error: "আপনার পরীক্ষার সময় শেষ হয়ে গেছে।", code: "DONE" };
    }
    // পুনঃপ্রবেশ — নতুন ডিভাইস-টোকেন (আগের ডিভাইস/ট্যাব বন্ধ হয়ে যাবে)
    const a = ctx.a;
    a.deviceToken = uuid_();
    a.resumes = (+a.resumes || 0) + 1;
    const events = pj_(a.eventsJson, []);
    events.push({ t: now, type: "resume", detail: "" });
    const newFp = cleanFp_(meta.fp);
    if (newFp && a.fp && String(a.fp) !== newFp) events.push({ t: now, type: "devchg", detail: "ডিভাইস বদল" });
    if (newFp) a.fp = newFp;
    if (cleanIp_(meta.ip)) a.ip = cleanIp_(meta.ip);
    a.eventsJson = JSON.stringify(events.slice(-120));
    a.lastSeenMs = now;
    saveAttempt_(ctx);
  } else {
    if (now > startMs + quiz.entryWindowMin * 60000 && !resetPass_(reg.id, quiz.id)) return { error: "এই কুইজে প্রবেশের সময়সীমা শেষ হয়ে গেছে।", code: "CLOSED" };

    const pool = Object.keys(qmap).map(function (k) { return qmap[k]; }).filter(function (q) { return q.active && q.options.length >= 2; });
    if (!pool.length) return { error: "কুইজের প্রশ্ন প্রস্তুত নেই, আয়োজকদের জানান।", code: "NO_QUESTIONS" };
    const order = buildOrder_(pool, quiz.questionCount);
    ensureHeaders_(getSheet_("Attempts"), ATTEMPT_HEADERS);

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      ctx = attemptsForReg_(reg.id).filter(function (c) { return String(c.a.quizId) === String(quizId); })[0];
      if (!ctx) {
        const startedAt = Date.now();
        const a = {
          id: uuid_(), quizId: quizId, registrationId: reg.id, name: reg.name, className: reg.className, institution: reg.institution,
          phone: reg.phone, status: "in_progress", startedAtMs: startedAt, submittedAtMs: "", deadlineMs: startedAt + (quiz.perQuestionSec > 0 ? order.length * quiz.perQuestionSec * 1000 : quiz.durationMin * 60000),
          fp: cleanFp_(meta.fp), ip: cleanIp_(meta.ip), qStartMs: startedAt, teleJson: "{}",
          orderJson: JSON.stringify(order), answersJson: "{}", answered: 0, tab: 0, shot: 0, fsexit: 0, devtools: 0, copy: 0, rightclick: 0,
          resumes: 0, deviceToken: uuid_(), lastSeenMs: startedAt, currentIndex: 0, eventsJson: "[]", createdAt: new Date().toISOString(),
        };
        appendByHeaders_(getSheet_("Attempts"), a, true);
        ctx = loadAttempt_(a.id);
      }
    } finally {
      lock.releaseLock();
    }
  }

  const a = ctx.a;
  const order = pj_(a.orderJson, []);
  return {
    attemptId: a.id, deviceToken: a.deviceToken, endsAtMs: +a.deadlineMs, serverNow: Date.now(), title: quiz.title,
    questions: buildQuestionsForClient_(order, qmap), answers: answersForClient_(a), currentIndex: +a.currentIndex || 0,
    maxTabSwitches: quiz.maxTabSwitches, syncSeconds: syncSeconds_(), tabSwitches: +a.tab || 0,
    startedAtMs: +a.startedAtMs, perQuestionSec: quiz.perQuestionSec || 0, forceFs: quiz.forceFs !== false, qStartMs: +a.qStartMs || +a.startedAtMs,
    annNow: annMax_(annList_(quizId)), announcements: annList_(quizId).filter(function (x) { return x.t > Date.now() - 20 * 60000; }).slice(-3),
    student: { name: reg.name, phone: reg.phone },
  };
}

/** sync/submit-এর সাধারণ অংশ */
function attemptForClient_(reg, body) {
  const ctx = loadAttempt_(body.attemptId);
  if (!ctx || String(ctx.a.registrationId) !== String(reg.id)) return { error: "পরীক্ষার তথ্য পাওয়া যায়নি।", code: "NOT_FOUND" };
  return { ctx: ctx };
}

function syncQuiz_(reg, body, isSubmit) {
  const r = attemptForClient_(reg, body);
  if (r.error) return r;
  const ctx = r.ctx;
  const a = ctx.a;
  const now = Date.now();
  if (a.status !== "in_progress") return { status: a.status, serverNow: now };
  if (String(a.deviceToken) !== String(body.deviceToken)) return { error: "superseded", code: "SUPERSEDED" };

  const quiz = quizById_(a.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি", code: "NOT_FOUND" };

  const tooManyTabs = applySync_(ctx, quiz, body, now);

  if (isSubmit) {
    const reason = String(body.reason || "manual");
    const status = reason === "timeout" ? "timeout" : reason === "violation" ? "auto_submitted" : "submitted";
    finalizeAttempt_(ctx, quiz, status, reason);
    return { status: ctx.a.status, serverNow: Date.now() };
  }
  if (tooManyTabs) {
    finalizeAttempt_(ctx, quiz, "auto_submitted", "tab", questionMap_());
    return { status: "auto_submitted", serverNow: Date.now() };
  }
  if (now > +a.deadlineMs + SUBMIT_GRACE_MS) {
    finalizeAttempt_(ctx, quiz, "timeout", "timeout", questionMap_());
    return { status: "timeout", serverNow: Date.now() };
  }
  saveAttempt_(ctx);
  const since = +body.annSince || 0;
  return {
    status: "in_progress", serverNow: now, remainingMs: Math.max(0, +a.deadlineMs - now), endsAtMs: +a.deadlineMs,
    annNow: annMax_(annList_(a.quizId)), announcements: annList_(a.quizId).filter(function (x) { return x.t > since; }).slice(-3),
  };
}

/* =====================================================================
 * ইমেইল (MailApp) — ব্যর্থ হলেও মূল কাজ থামে না
 * ===================================================================== */

const BN_D = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
const BN_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

function bnDigits_(s) {
  return String(s).replace(/[0-9]/g, function (d) { return BN_D[+d]; });
}

/** ISO → "১ জানুয়ারি ২০২৭, সকাল ১০:০০" (ঢাকার সময়) */
function bnDateTime_(iso) {
  const t = new Date(iso).getTime();
  if (isNaN(t)) return "";
  const d = new Date(t + 6 * 3600000);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const period = h < 4 ? "রাত" : h < 6 ? "ভোর" : h < 12 ? "সকাল" : h < 15 ? "দুপুর" : h < 18 ? "বিকাল" : h < 20 ? "সন্ধ্যা" : "রাত";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return bnDigits_(d.getUTCDate()) + " " + BN_MONTHS[d.getUTCMonth()] + " " + bnDigits_(d.getUTCFullYear()) + ", " + period + " " + bnDigits_(h12 + ":" + ("0" + m).slice(-2));
}

/* ---- ইমেইল পাঠানো: আগে মূল অ্যাকাউন্ট (দিনে ~১০০টি), শেষ হলে একে একে "রিলে" অ্যাকাউন্টগুলো ---- */

const QUOTA_ERR = /too many times|limit|quota|exceeded/i;

function loadRelays_() {
  return pj_(getSettings_().mailRelays, []).filter(function (r) { return r && r.url && r.secret; });
}

function saveRelays_(list) {
  const sh = getSheet_("Settings");
  const row = findRow_(sh, "mailRelays", 1);
  putSetting_(sh, row > 0 ? row : 0, "mailRelays", JSON.stringify(list));
  cacheDrop_(["settings_v1", "relayq"]);
}

/** অন্য Google অ্যাকাউন্টের MailRelay ওয়েব অ্যাপে অনুরোধ পাঠায় */
function relayCall_(relay, payload) {
  try {
    const resp = UrlFetchApp.fetch(relay.url, {
      method: "post", contentType: "text/plain;charset=utf-8", muteHttpExceptions: true, followRedirects: true,
      payload: JSON.stringify(Object.assign({ secret: relay.secret }, payload)),
    });
    return pj_(resp.getContentText(), null) || { ok: false, code: "BAD", message: "রিলে থেকে সঠিক উত্তর আসেনি (URL বা ‘Who has access: Anyone’ দেখুন)" };
  } catch (e) {
    return { ok: false, code: "NET", message: String(e) };
  }
}

function relayKey_(r) { return "rx_" + hashPw_(r.url).slice(0, 16); }

function ownerEmail_() {
  try { return Session.getEffectiveUser().getEmail(); } catch (e) { return ""; }
}

/** fetchQuota=true হলে প্রতিটি রিলের আজকের বাকি কোটা আগে জেনে নেয় (বাল্ক পাঠানোর জন্য) */
function makeMailer_(fetchQuota) {
  let local = MailApp.getRemainingDailyQuota();
  const replyTo = ownerEmail_();
  const relays = loadRelays_().map(function (r) { return { url: r.url, secret: r.secret, label: r.label || "", remaining: null, dead: false }; });
  relays.forEach(function (r) {
    if (cacheGet_(relayKey_(r))) { r.remaining = 0; return; } // আজ কোটা শেষ বলে ক্যাশে আছে
    if (fetchQuota) {
      const q = relayCall_(r, { action: "quota" });
      if (q.ok) r.remaining = +q.remaining || 0; else r.dead = true;
    }
  });
  return {
    remaining: function () {
      return local + relays.reduce(function (sum, r) { return sum + (r.dead ? 0 : r.remaining === null ? 1 : r.remaining); }, 0);
    },
    send: function (to, subject, html) {
      if (!to) return false;
      if (local > 0) {
        try {
          MailApp.sendEmail({ to: String(to), subject: subject, htmlBody: html, name: MAIL_NAME });
          local--;
          return true;
        } catch (e) {
          if (!QUOTA_ERR.test(String(e))) { Logger.log("ইমেইল পাঠানো যায়নি: " + e); return false; } // ঠিকানা ভুল ইত্যাদি
          local = 0;
        }
      }
      for (let i = 0; i < relays.length; i++) {
        const r = relays[i];
        if (r.dead || r.remaining === 0) continue;
        const j = relayCall_(r, { action: "send", to: String(to), subject: subject, html: html, name: MAIL_NAME, replyTo: replyTo });
        if (j.ok) { r.remaining = j.remaining === undefined ? null : +j.remaining; return true; }
        if (j.code === "QUOTA") { r.remaining = 0; cachePut_(relayKey_(r), 1, 1800); continue; }
        if (j.code === "MAIL") return false; // ঠিকানা ভুল
        r.dead = true; // সংযোগ/সিক্রেট সমস্যা — এই রিলে বাদ
      }
      return false;
    },
  };
}

function sendMailSafe_(to, subject, html) {
  if (!to) return false;
  try {
    if (MailApp.getRemainingDailyQuota() > 0) {
      MailApp.sendEmail({ to: String(to), subject: subject, htmlBody: html, name: MAIL_NAME });
      return true;
    }
  } catch (e) {
    if (!QUOTA_ERR.test(String(e))) { Logger.log("ইমেইল পাঠানো যায়নি: " + e); return false; }
  }
  return makeMailer_(false).send(to, subject, html);
}

/** তালিকার সবাইকে একে একে পাঠায়; সময়/কোটা শেষ হলে থেমে nextFrom জানায় (সেখান থেকে আবার শুরু করা যায়, কাউকে দুবার যায় না) */
function sendList_(list, from, buildMail) {
  const mailer = makeMailer_(true);
  const t0 = Date.now();
  let sent = 0, failed = 0, i = Math.max(0, +from || 0);
  for (; i < list.length; i++) {
    if (mailer.remaining() <= 0 || Date.now() - t0 > 240000) break;
    const m = buildMail(list[i]);
    if (mailer.send(list[i].email, m.subject, m.html)) sent++;
    else if (mailer.remaining() <= 0) break;
    else failed++;
  }
  return { sent: sent, failed: failed, total: list.length, nextFrom: i < list.length ? i : null, remaining: mailer.remaining() };
}

/** সব অ্যাকাউন্ট মিলিয়ে আজ আর কয়টি ইমেইল পাঠানো যাবে (রিলের সংখ্যা ২ মিনিট ক্যাশে থাকে) */
function totalMailQuota_() {
  const c = cacheGet_("relayq");
  if (c) return c;
  let total = MailApp.getRemainingDailyQuota();
  loadRelays_().forEach(function (r) {
    const q = relayCall_(r, { action: "quota" });
    if (q.ok) total += +q.remaining || 0;
  });
  cachePut_("relayq", total, 120);
  return total;
}

function mailLayout_(title, lines, withLink) {
  const site = String(getSettings_().siteUrl || "").replace(/\/$/, "");
  const link = site && withLink ? '<p><a href="' + site + '/student/login" style="background:#151a4f;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:bold">লগইন করুন</a></p>' : "";
  return (
    '<div style="font-family:Arial,sans-serif;max-width:540px;margin:auto;border:1px solid #e6dcc3;border-radius:12px;overflow:hidden">' +
    '<div style="background:#151a4f;color:#fff;padding:14px 20px;border-bottom:4px solid #d81b60"><b style="font-size:18px">নববর্ষ কুইজ-২০২৭</b><div style="color:#f4b52e;font-size:12px">অগ্রদূত-এর আয়োজনে</div></div>' +
    '<div style="padding:18px 20px"><h2 style="color:#151a4f;margin:0 0 10px">' + title + "</h2>" +
    lines.map(function (l) { return '<p style="line-height:1.6;margin:8px 0">' + l + "</p>"; }).join("") + link +
    '<p style="color:#888;font-size:12px;margin-top:18px">— অগ্রদূত · নববর্ষ কুইজ-২০২৭</p></div></div>'
  );
}

function nextQuiz_() {
  const now = Date.now();
  const list = allQuizzes_()
    .filter(function (q) { return q.status === "published" && now <= new Date(q.startAt).getTime() + q.entryWindowMin * 60000; })
    .sort(function (a, b) { return new Date(a.startAt) - new Date(b.startAt); });
  return list[0] || null;
}

/** ১) নিবন্ধন সম্পন্ন হলে */
function notifyRegistered_(reg) {
  sendMailSafe_(
    reg.email,
    "নববর্ষ কুইজ-২০২৭ — আপনার নিবন্ধন গ্রহণ করা হয়েছে",
    mailLayout_("ধন্যবাদ, " + reg.name + "!", [
      "নববর্ষ কুইজ-২০২৭-এ আপনার নিবন্ধনের আবেদন পেয়েছি। বর্তমান অবস্থা: <b>পেন্ডিং</b>।",
      "আপনার পাঠানো নিবন্ধন ফি যাচাই করে আমরা নিবন্ধন কনফার্ম করব — কনফার্ম হলে আরেকটি ইমেইল পাবেন।",
      "নিবন্ধনের অবস্থা সাইটের ‘নিবন্ধন স্ট্যাটাস’ পেইজ থেকেও দেখতে পারবেন।",
    ], false)
  );
}

/** ২) নিবন্ধন কনফার্ম হলে */
function notifyConfirmed_(reg) {
  const lines = [
    "অভিনন্দন! নববর্ষ কুইজ-২০২৭-এ আপনার নিবন্ধন <b>কনফার্ম</b> হয়েছে।",
    "নিবন্ধনের সময় দেওয়া ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করলে ‘লাইভ কুইজ দিন’ বাটন দেখতে পাবেন।",
  ];
  const q = nextQuiz_();
  if (q) lines.push("পরবর্তী লাইভ কুইজ: <b>" + q.title + "</b> — " + bnDateTime_(q.startAt) + " (সময় " + bnDigits_(q.durationMin) + " মিনিট)।");
  sendMailSafe_(reg.email, "নববর্ষ কুইজ-২০২৭ — আপনার নিবন্ধন কনফার্ম হয়েছে ✓", mailLayout_("কনফার্মেশন, " + reg.name, lines, true));
}

/** ৩) লাইভ কুইজের তারিখ ঠিক হলে */
function quizScheduledMail_(reg, quiz) {
  return {
    subject: "নববর্ষ কুইজ-২০২৭ — লাইভ কুইজের তারিখ ঠিক হয়েছে",
    html: mailLayout_("লাইভ কুইজের সময়সূচি", [
      "প্রিয় " + reg.name + ", আপনার জন্য সুখবর! লাইভ কুইজের সময় নির্ধারিত হয়েছে:",
      "<b>" + quiz.title + "</b><br>তারিখ ও সময়: <b>" + bnDateTime_(quiz.startAt) + "</b><br>প্রশ্ন: " + bnDigits_(quiz.questionCount) + "টি · সময়: " + bnDigits_(quiz.durationMin) + " মিনিট",
      "নির্ধারিত সময়ে লগইন করে ‘লাইভ কুইজ দিন’ বাটনে ক্লিক করুন। শুরুর আগে নিয়মগুলো ভালো করে পড়ে নেবেন।",
    ], true),
  };
}

function sendQuizEmails_(quiz, from) {
  const regs = sheetObjects_(getSheet_("Registrations")).filter(function (r) { return r.status === "confirmed"; });
  const res = sendList_(regs, from, function (r) { return quizScheduledMail_(r, quiz); });
  if (res.sent > 0) {
    const sh = getSheet_("Quizzes");
    const row = findRow_(sh, quiz.id);
    if (row > 0) sh.getRange(row, QUIZ_HEADERS.indexOf("mailSentAt") + 1).setValue(new Date().toISOString());
  }
  cacheDrop_(["relayq"]);
  return res;
}

function notifyCancelled_(regId, quizTitle) {
  const sh = getSheet_("Registrations");
  const row = findRow_(sh, regId);
  if (row < 0) return;
  const hs = headers_(sh);
  const reg = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
  sendMailSafe_(
    reg.email,
    "নববর্ষ কুইজ-২০২৭ — আপনার পরীক্ষা বাতিল করা হয়েছে",
    mailLayout_("পরীক্ষা বাতিল", [
      "প্রিয় " + reg.name + ", ‘" + quizTitle + "’ কুইজে সন্দেহজনক কার্যকলাপ শনাক্ত হওয়ায় আয়োজকরা আপনার পরীক্ষা বাতিল করেছেন।",
      "এ বিষয়ে কিছু জানার থাকলে সাইটের ‘যোগাযোগ’ পেইজ থেকে আমাদের জানান।",
    ], false)
  );
}

/* =====================================================================
 * সনদপত্র (সার্টিফিকেট): স্বাক্ষরকারী, কনফিগ, শিক্ষার্থী/অ্যাডমিনের ডেটা, যাচাই
 * ===================================================================== */

function sigFolder_() {
  const it = DriveApp.getFoldersByName(SIG_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(SIG_FOLDER);
}

/** স্বাক্ষরের ছবি Drive থেকে পড়ে data: URL বানায় (ব্রাউজারে ক্যানভাসে আঁকতে CORS ঝামেলা এড়াতে) */
function sigImageData_(sig) {
  if (!sig || !sig.fileId) return "";
  const key = "sigimg_" + sig.id + "_" + String(sig.fileId).slice(-6);
  const c = cacheGet_(key);
  if (c && c.d) return c.d;
  try {
    const blob = DriveApp.getFileById(sig.fileId).getBlob();
    const d = "data:" + blob.getContentType() + ";base64," + Utilities.base64Encode(blob.getBytes());
    if (d.length < 90000) cachePut_(key, { d: d }, 21600);
    return d;
  } catch (e) {
    Logger.log("sig image: " + e);
    return "";
  }
}

function allSignatories_() {
  return sheetObjects_(getSheet_("Signatories")).map(function (o) { return { id: o.id, name: String(o.name), designation: String(o.designation || ""), nameEn: String(o.nameEn || ""), designationEn: String(o.designationEn || ""), fileId: String(o.fileId || ""), _row: o._row }; });
}

function listSignatories_() {
  return allSignatories_().map(function (s) { return { id: s.id, name: s.name, designation: s.designation, nameEn: s.nameEn, designationEn: s.designationEn, imageData: sigImageData_(s) }; });
}

function saveSignatory_(b) {
  const name = safeText_(b.name, 60);
  const designation = safeText_(b.designation, 80);
  const nameEn = safeText_(b.nameEn, 60);
  const designationEn = safeText_(b.designationEn, 80);
  if (name.length < 2) return { error: "স্বাক্ষরকারীর নাম দিন" };
  if (designation.length < 2) return { error: "পদবি/পরিচয় দিন (যেমনঃ সভাপতি, অগ্রদূত)" };
  const sh = getSheet_("Signatories");
  ensureHeaders_(sh, ["id", "name", "designation", "fileId", "createdAt", "nameEn", "designationEn"]);
  const hasImg = !!b.imageData;
  if (hasImg && (!/^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(String(b.imageData)) || String(b.imageData).length > 260000)) return { error: "স্বাক্ষরের ছবি PNG হতে হবে এবং ১৮০ KB-এর ছোট হতে হবে" };
  const row = b.id ? findRow_(sh, b.id) : -1;
  if (row < 0 && !hasImg) return { error: "স্বাক্ষরের PNG ছবি দিন" };
  if (row < 0 && allSignatories_().length >= 3) return { error: "সর্বোচ্চ ৩টি স্বাক্ষর যোগ করা যায় — আগে একটি মুছুন" };
  let fileId = "";
  let old = null;
  if (row > 0) {
    const hs = headers_(sh);
    old = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
    fileId = String(old.fileId || "");
  }
  if (hasImg) {
    const bytes = Utilities.base64Decode(String(b.imageData).split(",")[1]);
    const blob = Utilities.newBlob(bytes, "image/png", "sig_" + Date.now() + ".png");
    const file = sigFolder_().createFile(blob);
    if (old && old.fileId) { try { DriveApp.getFileById(String(old.fileId)).setTrashed(true); } catch (e) { /* ignore */ } }
    fileId = file.getId();
  }
  const obj = { id: old ? old.id : uuid_(), name: name, designation: designation, nameEn: nameEn, designationEn: designationEn, fileId: fileId, createdAt: old ? old.createdAt : new Date().toISOString() };
  if (row > 0) writeRow_(sh, row, headers_(sh), obj);
  else appendByHeaders_(sh, obj);
  return { id: obj.id };
}

function deleteSignatory_(id) {
  const sh = getSheet_("Signatories");
  const row = findRow_(sh, id);
  if (row < 0) return "স্বাক্ষরকারী পাওয়া যায়নি";
  const hs = headers_(sh);
  const o = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
  if (o.fileId) { try { DriveApp.getFileById(String(o.fileId)).setTrashed(true); } catch (e) { /* ignore */ } }
  sh.deleteRow(row);
  // কুইজগুলোর তালিকা থেকেও সরানো
  const qs = getSheet_("Quizzes");
  const qh = headers_(qs);
  const col = qh.indexOf("certSigners") + 1;
  if (col > 0) {
    sheetObjects_(qs).forEach(function (q) {
      const ids = pj_(q.certSigners, []);
      if (ids.indexOf(id) >= 0) qs.getRange(q._row, col).setValue(JSON.stringify(ids.filter(function (x) { return x !== id; })));
    });
  }
  return "";
}

function saveCertConfig_(b) {
  const sh = getSheet_("Quizzes");
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = findRow_(sh, b.quizId);
  if (row < 0) return "কুইজ পাওয়া যায়নি";
  const winners = Math.floor(+b.certWinners);
  if (!(winners >= 0 && winners <= 100)) return "বিজয়ীর সংখ্যা ০ থেকে ১০০-এর মধ্যে দিন";
  const valid = {};
  allSignatories_().forEach(function (s) { valid[s.id] = 1; });
  const ids = (Array.isArray(b.certSigners) ? b.certSigners : []).filter(function (x, i, a) { return valid[x] && a.indexOf(x) === i; }).slice(0, 3);
  const hs = headers_(sh);
  const set = function (k, v) { sh.getRange(row, hs.indexOf(k) + 1).setValue(v); };
  set("certPublished", b.certPublished ? "TRUE" : "FALSE");
  set("certWinners", winners);
  set("certSigners", JSON.stringify(ids));
  set("certAuto", b.certAuto ? "TRUE" : "FALSE");
  set("certLang", b.certLang === "en" ? "en" : "bn");
  cacheDrop_(["win_" + b.quizId]);
  return "";
}

/** বিজয়ীদের র‍্যাঙ্ক: { attemptId: rank } (শুধু প্রথম N জন)। fresh=false হলে ক্যাশ ব্যবহার করে */
function winnersMap_(quiz, fresh) {
  const n = quiz.certWinners;
  if (!n) return {};
  const key = "win_" + quiz.id;
  if (!fresh) {
    const c = cacheGet_(key);
    if (c && c.n === n) return c.m;
  }
  const data = allAttempts_(quiz.id);
  const done = data.list.filter(isDone_).sort(rankCmp_);
  const m = {};
  done.slice(0, n).forEach(function (a, i) { m[a.id] = i + 1; });
  cachePut_(key, { n: n, m: m }, 120);
  return m;
}

/** অ্যাডমিনের বদলানো সনদের লেখা (শুধু যেগুলো বদলানো হয়েছে; বাকিগুলো ডিফল্ট) */
function getCertText_(lang) {
  const raw = pj_(getSettings_()[lang === "en" ? "certTextEn" : "certText"], {});
  const out = {};
  CERT_TEXT_KEYS.forEach(function (k) { if (typeof raw[k] === "string" && raw[k].trim()) out[k] = raw[k]; });
  return out;
}

function saveCertText_(texts, lang) {
  const out = {};
  CERT_TEXT_KEYS.forEach(function (k) {
    const v = String((texts || {})[k] === undefined ? "" : texts[k]).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 400);
    if (v) out[k] = v;
  });
  const sh = getSheet_("Settings");
  const key = lang === "en" ? "certTextEn" : "certText";
  const row = findRow_(sh, key, 1);
  putSetting_(sh, row > 0 ? row : 0, key, JSON.stringify(out));
  cacheDrop_(["settings_v1"]);
  return out;
}

function certSerial_(attemptId) {
  return "NQ27-" + String(attemptId).replace(/-/g, "").slice(0, 8).toUpperCase();
}

/** সনদের জন্য একসাথে ডেটা: স্বাক্ষরকারী (ছবিসহ) একবার, আর প্রাপকদের তালিকা */
/** নিবন্ধনের আইডি → ইংরেজি নাম (সনদে বাংলা নামের নিচে ছাপার জন্য) */
function nameEnMap_() {
  const m = {};
  sheetObjects_(getSheet_("Registrations")).forEach(function (r) { m[r.id] = String(r.nameEn || ""); });
  return m;
}

/** নিবন্ধনের আইডি → { nameEn, institutionEn } (ইংরেজি সনদের জন্য) */
function regExtraMap_() {
  const m = {};
  sheetObjects_(getSheet_("Registrations")).forEach(function (r) { m[r.id] = { nameEn: String(r.nameEn || ""), institutionEn: String(r.institutionEn || "") }; });
  return m;
}

function certPayload_(quiz, attempts, kind, winMap) {
  const enMap = regExtraMap_();
  const lang = quiz.certLang === "en" ? "en" : "bn";
  const sigs = allSignatories_();
  const signers = quiz.certSigners
    .map(function (id) { return sigs.filter(function (s) { return s.id === id; })[0]; })
    .filter(Boolean)
    .map(function (s) { return { name: s.name, designation: s.designation, nameEn: s.nameEn, designationEn: s.designationEn, imageData: sigImageData_(s) }; });
  return {
    kind: kind,
    lang: lang,
    quiz: { id: quiz.id, title: quiz.title, titleEn: quiz.titleEn || "", startAt: quiz.startAt },
    siteUrl: String(getSettings_().siteUrl || ""),
    texts: getCertText_(lang),
    signers: signers,
    items: attempts.map(function (a) {
      const ex = enMap[a.registrationId] || {};
      return { id: a.id, name: String(a.name), nameEn: ex.nameEn || "", institutionEn: ex.institutionEn || "", className: String(a.className), institution: String(a.institution), rank: winMap[a.id] || 0, serial: certSerial_(a.id) };
    }),
  };
}

/** মূল ফলাফল-তালিকায় গণ্য কি না: স্বাভাবিক জমা হলে হ্যাঁ; অটো-জমা বা বাতিল হলে ভাইভা সম্পন্ন (নম্বর দেওয়া) হলে তবেই */
function isDone_(a) {
  const v = String(a.vivaStatus || "");
  if (v === "done") return true;
  if (DONE_STATUSES.indexOf(a.status) < 0) return false;
  return v !== "pending" && v !== "absent"; // ভাইভার অপেক্ষায় বা অনুপস্থিত — তালিকায় নেই
}

/** র‍্যাংকের ক্রম: বেশি নম্বর → (সমান হলে) ভাইভার নম্বরধারী পেছনে → কম সময় → আগে শুরু */
function rankCmp_(x, y) {
  return (+y.score || 0) - (+x.score || 0) || (String(x.vivaStatus) === "done" ? 1 : 0) - (String(y.vivaStatus) === "done" ? 1 : 0) || (+x.timeMs || 0) - (+y.timeMs || 0) || (+x.startedAtMs || 0) - (+y.startedAtMs || 0);
}

/** শিক্ষার্থী নিজের সনদ চায় */
function studentCertificate_(reg, quizId, kind) {
  const quiz = quizById_(quizId);
  if (!quiz || !quiz.certPublished) return { error: "এই কুইজের সনদ এখনো প্রকাশ করা হয়নি।", code: "NOT_PUBLISHED" };
  const mine = attemptsForReg_(reg.id).filter(function (c) { return String(c.a.quizId) === String(quizId); })[0];
  if (!mine || !isDone_(mine.a)) return { error: "সনদ শুধু যারা পরীক্ষায় অংশ নিয়েছে তাদের জন্য।", code: "NOT_ELIGIBLE" };
  const winMap = winnersMap_(quiz, false);
  if (kind === "winner" && !winMap[mine.a.id]) return { error: "আপনি বিজয়ীদের তালিকায় নেই।", code: "NOT_WINNER" };
  if (kind !== "winner" && kind !== "participation") return { error: "সনদের ধরন ঠিক নেই" };
  return certPayload_(quiz, [mine.a], kind, winMap);
}

/** অ্যাডমিনের জন্য: ids দিলে শুধু ওই চেষ্টাগুলো, নইলে ধরন অনুযায়ী সবাই */
function adminCertificateBatch_(b) {
  const quiz = quizById_(b.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  const kind = b.kind === "winner" ? "winner" : "participation";
  finalizeExpired_(b.quizId);
  const winMap = winnersMap_(quiz, true);
  let list = allAttempts_(b.quizId).list.filter(isDone_);
  if (Array.isArray(b.ids) && b.ids.length) {
    const want = {};
    b.ids.forEach(function (i) { want[i] = 1; });
    list = list.filter(function (a) { return want[a.id]; });
  }
  if (kind === "winner") list = list.filter(function (a) { return winMap[a.id]; }).sort(function (x, y) { return winMap[x.id] - winMap[y.id]; });
  else list = list.sort(function (x, y) { return String(x.name).localeCompare(String(y.name)); });
  if (!list.length) return { error: kind === "winner" ? "বিজয়ী নেই — ‘বিজয়ীর সংখ্যা’ দিয়েছেন কি?" : "কোনো অংশগ্রহণকারী নেই" };
  return certPayload_(quiz, list.slice(0, 400), kind, winMap);
}

/** সনদ নম্বর দিয়ে বৈধতা যাচাই (সবার জন্য খোলা) */
function verifyCertificate_(code) {
  const gk = "vf_global";
  const g = cacheGet_(gk) || { n: 0 };
  if (g.n >= 60) return { error: "এখন অনেক অনুরোধ — কিছুক্ষণ পরে চেষ্টা করুন।" };
  cachePut_(gk, { n: g.n + 1 }, 600);
  const c = String(code || "").toUpperCase().replace(/^NQ27-?/, "").replace(/[^0-9A-F]/g, "");
  if (c.length < 8) return { error: "সনদ নম্বর সঠিক নয় (যেমনঃ NQ27-3F9A12CD)" };
  const a = allAttempts_("").list.filter(function (x) { return String(x.id).replace(/-/g, "").slice(0, 8).toUpperCase() === c.slice(0, 8) && isDone_(x); })[0];
  if (!a) return { valid: false };
  const quiz = quizById_(a.quizId);
  if (!quiz || !quiz.certPublished) return { valid: false };
  const win = winnersMap_(quiz, false)[a.id] || 0;
  return { valid: true, name: String(a.name), nameEn: nameEnMap_()[a.registrationId] || "", className: String(a.className), institution: String(a.institution), quizTitle: quiz.title, quizDate: quiz.startAt, winnerRank: win };
}

/** সনদ তৈরির ইমেইল: অংশগ্রহণকারী সবাইকে (বিজয়ীদের জন্য আলাদা বার্তা) */
function certMail_(r, quiz) {
  const win = r.rank > 0;
  return {
    subject: win ? "অভিনন্দন! নববর্ষ কুইজ-২০২৭ — আপনার সম্মাননা সনদ প্রস্তুত 🏆" : "নববর্ষ কুইজ-২০২৭ — আপনার অংশগ্রহণ সনদ প্রস্তুত",
    html: mailLayout_(win ? "অভিনন্দন, " + escHtml_(r.name) + "!" : "ধন্যবাদ, " + escHtml_(r.name) + "!", win
      ? [
          "‘" + escHtml_(quiz.title) + "’ কুইজে আপনি <b>" + bnDigits_(r.rank) + " নম্বর</b> স্থান অর্জন করেছেন! আপনার <b>সম্মাননা সনদ</b> ও <b>অংশগ্রহণ সনদ</b> — দুটোই প্রস্তুত।",
          "লগইন করে ‘আমার সনদপত্র’ অংশ থেকে PDF ডাউনলোড করুন।",
        ]
      : [
          "‘" + escHtml_(quiz.title) + "’ কুইজে অংশগ্রহণের জন্য আন্তরিক ধন্যবাদ। আপনার <b>অংশগ্রহণ সনদ</b> প্রস্তুত হয়েছে।",
          "লগইন করে ‘আমার সনদপত্র’ অংশ থেকে PDF ডাউনলোড করুন।",
        ], true),
  };
}

function sendCertEmails_(quiz, from) {
  finalizeExpired_(quiz.id);
  const winMap = winnersMap_(quiz, true);
  const regMap = {};
  sheetObjects_(getSheet_("Registrations")).forEach(function (r) { regMap[r.id] = r; });
  const list = allAttempts_(quiz.id).list.filter(isDone_).map(function (a) {
    const r = regMap[a.registrationId];
    return r ? { email: r.email, name: r.name, rank: winMap[a.id] || 0 } : null;
  }).filter(Boolean);
  const res = sendList_(list, from, function (r) { return certMail_(r, quiz); });
  const sh = getSheet_("Quizzes");
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = findRow_(sh, quiz.id);
  const hs = headers_(sh);
  if (row > 0) {
    sh.getRange(row, hs.indexOf("certMailNext") + 1).setValue(res.nextFrom === null ? 0 : res.nextFrom);
    if (res.nextFrom === null) sh.getRange(row, hs.indexOf("certMailedAt") + 1).setValue(new Date().toISOString());
  }
  cacheDrop_(["relayq"]);
  return res;
}

/** প্রতি ৫ মিনিটে: ‘অটো’ চালু কুইজের পরীক্ষা শেষ হলে সনদ প্রকাশ করে ইমেইল পাঠায় (কোটা শেষ হলে পরের বারে বাকিদের) */
/** কুইজ শুরুর ১ ঘণ্টার মধ্যে থাকলে কনফার্মড সবাইকে একবার "শীঘ্রই শুরু" রিমাইন্ডার */
function reminderTick_() {
  const now = Date.now();
  allQuizzes_().forEach(function (q) {
    const start = new Date(q.startAt).getTime();
    if (q.status !== "published" || q.remindMailedAt || now >= start || start - now > 3600000) return;
    const regs = sheetObjects_(getSheet_("Registrations")).filter(function (r) { return r.status === "confirmed"; });
    const from = +cacheGet_("remind_" + q.id) || 0;
    const res = sendList_(regs, from, function (r) {
      return {
        subject: "⏰ নববর্ষ কুইজ-২০২৭ — আর ১ ঘণ্টার মধ্যে শুরু!",
        html: mailLayout_("কুইজ শীঘ্রই শুরু ⏰", ["প্রিয় " + escHtml_(r.name) + ", ‘" + escHtml_(q.title) + "’ শুরু হবে <b>" + bnDateTime_(q.startAt) + "</b>।", "এখনই লগইন করে ইন্টারনেট ও ডিভাইস ঠিক আছে কিনা দেখে নিন; শুরুর সময় ‘লাইভ কুইজ দিন’ বাটন চালু হবে।"], true),
      };
    });
    if (res.nextFrom === null) {
      const sh = getSheet_("Quizzes");
      ensureHeaders_(sh, QUIZ_HEADERS);
      const row = findRow_(sh, q.id);
      if (row > 0) sh.getRange(row, headers_(sh).indexOf("remindMailedAt") + 1).setValue(new Date().toISOString());
    } else cachePut_("remind_" + q.id, res.nextFrom, 3600);
  });
}

function certAutoTick_() {
  const now = Date.now();
  allQuizzes_().forEach(function (q) {
    if (!q.certAuto || q.status !== "published" || q.certMailedAt) return;
    if (now < quizEndMs_(q) + 90000) return; // সবার সময় শেষ ও জমা হওয়ার জন্য একটু অপেক্ষা
    const sh = getSheet_("Quizzes");
    const hs = headers_(sh);
    const row = findRow_(sh, q.id);
    if (row < 0) return;
    if (!q.certPublished) {
      sh.getRange(row, hs.indexOf("certPublished") + 1).setValue("TRUE");
      q.certPublished = true;
      cacheDrop_(["win_" + q.id, "public_v1"]);
      audit_("সিস্টেম", "সনদ অটো-প্রকাশ", q.title);
    }
    sendCertEmails_(q, q.certMailNext);
  });
}

/* =====================================================================
 * ফলাফল প্রকাশ: অ্যাডমিন চাইলে প্রত্যেক শিক্ষার্থী শুধু নিজের নম্বর দেখতে পায়
 * ===================================================================== */

function resultOf_(a, quiz) {
  const total = pj_(a.orderJson, []).length * quiz.marksPerQuestion;
  return { score: +a.score || 0, total: Math.round(total * 100) / 100, correct: +a.correct || 0, wrong: +a.wrong || 0, unanswered: +a.unanswered || 0, penalty: +a.penalty || 0, viva: String(a.vivaStatus || "") === "done" };
}

function resultMail_(x, quiz) {
  return {
    subject: "নববর্ষ কুইজ-২০২৭ — আপনার ফলাফল প্রকাশিত হয়েছে",
    html: mailLayout_("ফলাফল প্রকাশিত হয়েছে 📊", [
      "প্রিয় " + escHtml_(x.name) + ", ‘" + escHtml_(quiz.title) + "’ কুইজের ফলাফল প্রকাশ করা হয়েছে।",
      '<span style="display:block;text-align:center;font-size:30px;font-weight:bold;color:#151a4f;background:#fcf7ec;border:2px dashed #f4b52e;padding:12px;border-radius:8px">আপনার প্রাপ্ত নম্বর: ' + bnDigits_(x.score) + " / " + bnDigits_(x.total) + "</span>",
      x.viva ? "ভাইভা পরীক্ষার ভিত্তিতে আপনার নম্বর নির্ধারিত হয়েছে।" : "সঠিক " + bnDigits_(x.correct) + "টি · ভুল " + bnDigits_(x.wrong) + "টি · উত্তর না দেওয়া " + bnDigits_(x.unanswered) + "টি" + (quiz.negative ? " (নেগেটিভ মার্কিং প্রযোজ্য)" : ""),
      x.penalty > 0 ? "এই নম্বরে আয়োজকদের প্রশাসনিক নম্বর-কর্তন " + bnDigits_(x.penalty) + " অন্তর্ভুক্ত আছে।" : "",
      "লগইন করে প্রোফাইলের ‘আমার ফলাফল’ অংশেও দেখতে পারবেন। ফলাফলে অন্য কারও নম্বর দেখানো হয় না।",
    ].filter(Boolean), true),
  };
}

function sendResultEmails_(quiz, from) {
  const regMap = {};
  sheetObjects_(getSheet_("Registrations")).forEach(function (r) { regMap[r.id] = r; });
  const list = allAttempts_(quiz.id).list.filter(isDone_).map(function (a) {
    const r = regMap[a.registrationId];
    return r ? Object.assign({ email: r.email, name: r.name }, resultOf_(a, quiz)) : null;
  }).filter(Boolean);
  const res = sendList_(list, from, function (x) { return resultMail_(x, quiz); });
  const sh = getSheet_("Quizzes");
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = findRow_(sh, quiz.id);
  const hs = headers_(sh);
  if (row > 0) {
    sh.getRange(row, hs.indexOf("resultMailNext") + 1).setValue(res.nextFrom === null ? 0 : res.nextFrom);
    if (res.nextFrom === null) sh.getRange(row, hs.indexOf("resultMailedAt") + 1).setValue(new Date().toISOString());
  }
  cacheDrop_(["relayq"]);
  return res;
}

/** ফলাফল প্রকাশ/অপ্রকাশ। প্রকাশ করতে হলে সব পরীক্ষা শেষ ও জমা হতে হবে। */
function publishResult_(b) {
  const quiz = quizById_(b.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  const sh = getSheet_("Quizzes");
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = findRow_(sh, b.quizId);
  const hs = headers_(sh);
  const publish = !!b.publish;
  if (publish) {
    finalizeExpired_(b.quizId);
    const list = allAttempts_(b.quizId).list;
    const running = list.filter(function (a) { return a.status === "in_progress"; }).length;
    if (running) return { error: "এখনো " + running + " জন পরীক্ষা দিচ্ছে — সবার সময় শেষ হলে ফলাফল প্রকাশ করুন।" };
    if (!list.filter(isDone_).length) return { error: "এই কুইজে কেউ অংশ নেয়নি" };
  }
  sh.getRange(row, hs.indexOf("resultPublished") + 1).setValue(publish ? "TRUE" : "FALSE");
  let mail = null;
  if (publish && b.sendEmail && !quiz.resultMailedAt) mail = sendResultEmails_(Object.assign({}, quiz, { resultPublished: true }), 0);
  return { published: publish, mail: mail };
}

/* =====================================================================
 * লাইভ ঘোষণা, সময় বাড়ানো, দ্রুত-উত্তর শনাক্ত, ব্যাকআপ
 * ===================================================================== */

/** কুইজের ঘোষণাগুলো (ক্যাশে — প্রতি সিঙ্কে শিট পড়তে হয় না) */
function annList_(quizId) {
  const key = "ann_" + quizId;
  let list = cacheGet_(key);
  if (!list) {
    const cutoff = Date.now() - 6 * 3600000;
    list = sheetObjects_(getSheet_("Announcements"))
      .filter(function (a) { return String(a.quizId) === String(quizId) && +a.createdAtMs > cutoff; })
      .map(function (a) { return { id: a.id, message: String(a.message), t: +a.createdAtMs }; })
      .slice(-20);
    cachePut_(key, list, 600);
  }
  return list;
}

/** ঘোষণা-তালিকার সবচেয়ে বড় সময় (০ হলে কিছু নেই) — ক্লায়েন্ট এটাই "এ পর্যন্ত দেখেছি" হিসেবে ফেরত পাঠায়; ঘড়ির ওপর নির্ভর নেই */
function annMax_(list) {
  return list.reduce(function (m, x) { return Math.max(m, x.t); }, 0);
}

function announce_(quizId, message) {
  message = String(message || "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!message) return "ঘোষণার লেখা দিন";
  if (!quizById_(quizId)) return "কুইজ পাওয়া যায়নি";
  appendByHeaders_(getSheet_("Announcements"), { id: uuid_(), quizId: quizId, message: message, createdAtMs: Date.now() });
  cacheDrop_(["ann_" + quizId]);
  return "";
}

/** একজনের (attemptId) বা কুইজের সব চলমান পরীক্ষার্থীর (quizId) সময় বাড়ায় */
function extendTime_(b) {
  const min = Math.floor(+b.minutes);
  if (!(min >= 1 && min <= 120)) return { error: "১ থেকে ১২০ মিনিটের মধ্যে দিন" };
  const add = min * 60000;
  const data = b.attemptId ? null : allAttempts_(b.quizId);
  let count = 0;
  if (b.attemptId) {
    const ctx = loadAttempt_(b.attemptId);
    if (!ctx) return { error: "চেষ্টাটি পাওয়া যায়নি" };
    if (ctx.a.status !== "in_progress") return { error: "এই পরীক্ষা এখন আর চলছে না" };
    ctx.a.deadlineMs = Math.max(+ctx.a.deadlineMs, Date.now()) + add;
    const ev = pj_(ctx.a.eventsJson, []);
    ev.push({ t: Date.now(), type: "extended", detail: "+" + min + " মিনিট" });
    ctx.a.eventsJson = JSON.stringify(ev.slice(-120));
    saveAttempt_(ctx);
    count = 1;
  } else {
    data.list.filter(function (a) { return a.status === "in_progress"; }).forEach(function (a) {
      a.deadlineMs = Math.max(+a.deadlineMs, Date.now()) + add;
      writeRow_(getSheet_("Attempts"), a._row, data.hs, a);
      count++;
    });
  }
  return { count: count };
}

/** উত্তরগুলোর সময় থেকে গড় উত্তর-সময়; অস্বাভাবিক দ্রুত হলে সন্দেহজনক (বট/অন্যের কাছ থেকে দেখে দ্রুত টুকে দেওয়া) */
function answerPace_(a) {
  const ans = pj_(a.answersJson, {});
  const ts = Object.keys(ans).map(function (k) { return +ans[k].t || 0; }).filter(Boolean);
  if (!ts.length) return { count: 0, avgSec: 0, fast: false };
  const last = Math.max.apply(null, ts);
  const avgSec = Math.max(0, (last - +a.startedAtMs) / ts.length / 1000);
  return { count: ts.length, avgSec: Math.round(avgSec * 10) / 10, fast: ts.length >= 8 && avgSec < 3 };
}

function backupNow_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
  const name = "Backup " + Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd HHmm") + " — " + ss.getName();
  const copy = DriveApp.getFileById(ss.getId()).makeCopy(name, folder);
  const files = [];
  const fi = folder.getFiles();
  while (fi.hasNext()) { const f = fi.next(); files.push({ f: f, t: f.getDateCreated().getTime() }); }
  files.sort(function (x, y) { return y.t - x.t; });
  files.slice(10).forEach(function (x) { x.f.setTrashed(true); }); // শেষ ১০টি ব্যাকআপ রাখা হয়
  return { name: name, url: copy.getUrl(), kept: Math.min(files.length, 10) };
}

function backupTick() {
  try { backupNow_(); } catch (e) { Logger.log("backup: " + e); }
}

/* =====================================================================
 * অ্যাডমিন: মনিটর, বিস্তারিত, ফলাফল
 * ===================================================================== */

function flagged_(a) {
  return answerPace_(a).fast || (+a.tab || 0) > 0 || (+a.shot || 0) > 0 || (+a.devtools || 0) > 0 || (+a.copy || 0) >= 3 || (+a.resumes || 0) >= 2 || (+a.fsexit || 0) >= 3 || a.status === "auto_submitted";
}

function monitor_(quizId) {
  const quiz = quizById_(quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  finalizeExpired_(quizId);
  const data = allAttempts_(quizId);
  const confirmed = sheetObjects_(getSheet_("Registrations")).filter(function (r) { return r.status === "confirmed"; });
  const started = {};
  data.list.forEach(function (a) { started[a.registrationId] = 1; });

  const rows = data.list.map(function (a) {
    const total = pj_(a.orderJson, []).length;
    return {
      id: a.id, name: a.name, className: a.className, institution: a.institution, phone: normPhone_(a.phone), status: a.status,
      answered: +a.answered || 0, total: total, startedAt: +a.startedAtMs || 0, endsAt: +a.deadlineMs || 0, submittedAt: +a.submittedAtMs || 0,
      tab: +a.tab || 0, shot: +a.shot || 0, fsexit: +a.fsexit || 0, devtools: +a.devtools || 0, copy: +a.copy || 0, rightclick: +a.rightclick || 0,
      resumes: +a.resumes || 0, lastSeen: +a.lastSeenMs || 0, currentIndex: +a.currentIndex || 0, flags: flagged_(a), pace: answerPace_(a),
    };
  }).sort(function (x, y) {
    if ((x.status === "in_progress") !== (y.status === "in_progress")) return x.status === "in_progress" ? -1 : 1;
    return y.startedAt - x.startedAt;
  });

  const count = function (fn) { return rows.filter(fn).length; };
  return {
    serverNow: Date.now(), syncSeconds: syncSeconds_(),
    quiz: quiz,
    counts: {
      confirmed: confirmed.length, started: rows.length,
      inProgress: count(function (r) { return r.status === "in_progress"; }),
      submitted: count(function (r) { return DONE_STATUSES.indexOf(r.status) >= 0; }),
      cancelled: count(function (r) { return r.status === "cancelled"; }),
      suspicious: count(function (r) { return r.flags; }),
      notStarted: confirmed.filter(function (r) { return !started[r.id]; }).length,
    },
    rows: rows,
    notStarted: confirmed.filter(function (r) { return !started[r.id]; }).slice(0, 300).map(function (r) { return { name: r.name, phone: normPhone_(r.phone), className: r.className }; }),
  };
}

function attemptDetail_(attemptId) {
  const ctx = loadAttempt_(attemptId);
  if (!ctx) return { error: "চেষ্টাটি পাওয়া যায়নি" };
  const quiz = quizById_(ctx.a.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  const s = scoreAttempt_(ctx.a, quiz, questionMap_());
  const questions = s.detail.filter(function (d) { return d.q; }).map(function (d) {
    return {
      text: d.q.text, options: d.it.p.map(function (i) { return d.q.options[i]; }),
      chosen: d.ans ? d.ans.d : null, correct: d.it.p.indexOf(d.q.correct),
    };
  });
  return {
    questions: questions,
    events: pj_(ctx.a.eventsJson, []),
    summary: { correct: s.correct, wrong: s.wrong, unanswered: s.unanswered, score: s.score, timeMs: +ctx.a.timeMs || 0, avgSec: answerPace_(ctx.a).avgSec, fast: answerPace_(ctx.a).fast },
  };
}

const STATUS_BN = { in_progress: "পরীক্ষা দিচ্ছে", submitted: "জমা দিয়েছে", auto_submitted: "স্বয়ংক্রিয় জমা (নিয়ম ভঙ্গ)", timeout: "সময় শেষে জমা", cancelled: "বাতিল", reset: "রিসেট" };

function quizResults_(quizId) {
  const quiz = quizById_(quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  finalizeExpired_(quizId);
  const qmap = questionMap_();
  const data = allAttempts_(quizId);
  const rows = data.list.map(function (a) {
    let c = +a.correct || 0, w = +a.wrong || 0, u = +a.unanswered || 0, sc = +a.score || 0;
    if (DONE_STATUSES.indexOf(a.status) < 0 && String(a.vivaStatus) !== "done") {
      const s = scoreAttempt_(a, quiz, qmap);
      c = s.correct; w = s.wrong; u = s.unanswered; sc = s.score;
    }
    const finished = DONE_STATUSES.indexOf(a.status) >= 0 || isDone_(a);
    return {
      id: a.id, name: a.name, className: a.className, institution: a.institution, phone: normPhone_(a.phone),
      viva: String(a.vivaStatus || ""), vivaScore: a.vivaScore === "" || a.vivaScore === undefined ? null : +a.vivaScore,
      correct: c, wrong: w, unanswered: u, score: sc, timeMs: finished ? +a.timeMs || 0 : null,
      status: a.status, statusLabel: STATUS_BN[a.status] || a.status, flags: flagged_(a), startedAt: +a.startedAtMs || 0, rank: 0,
      penalty: +a.penalty || 0, penaltyNote: String(a.penaltyNote || ""), rawScore: a.rawScore === "" || a.rawScore === undefined ? null : +a.rawScore, reviewStatus: String(a.reviewStatus || ""),
    };
  });
  const doneIds = {};
  data.list.forEach(function (a) { if (isDone_(a)) doneIds[a.id] = 1; });
  const ranked = rows.filter(function (r) { return doneIds[r.id]; })
    .sort(function (x, y) { return y.score - x.score || (x.viva === "done" ? 1 : 0) - (y.viva === "done" ? 1 : 0) || x.timeMs - y.timeMs || x.startedAt - y.startedAt; });
  ranked.forEach(function (r, i) { r.rank = i + 1; });
  const rest = rows.filter(function (r) { return !r.rank; }).sort(function (x, y) { return y.startedAt - x.startedAt; });
  return { quiz: quiz, rows: ranked.concat(rest) };
}


/* =====================================================================
 * সন্দেহ-স্কোর (ঝুঁকি %), নম্বর-কর্তন ও রিভিউ
 *
 * সৎ কথা: এটা কোনো প্রমাণ নয় — আচরণের ধরন মিলিয়ে "রিভিউ করুন" সংকেত। ধীর ইন্টারনেট, মেধাবী শিক্ষার্থী বা
 * ফোনে না-ছোঁয়া পড়ার অভ্যাসে ভুল সংকেত (ফলস পজিটিভ) আসতে পারে। তাই কিছুই নিজে নিজে বাতিল হয় না — সিদ্ধান্ত অ্যাডমিনের।
 * ===================================================================== */

const RISK_WEIGHTS = { rhythm: 18, idle: 22, fit: 22, match: 13, focus: 15, device: 10 };
const RISK_HIGH = 55;
const RISK_MID = 30;

function clamp01_(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
function meanOf_(arr) { return arr.length ? arr.reduce(function (s, x) { return s + x; }, 0) / arr.length : 0; }
function sdOf_(arr, m) {
  if (arr.length < 2) return 0;
  return Math.sqrt(arr.reduce(function (s, x) { return s + (x - m) * (x - m); }, 0) / (arr.length - 1));
}
function medianOf_(arr) {
  if (!arr.length) return 0;
  const s = arr.slice().sort(function (x, y) { return x - y; });
  const h = Math.floor(s.length / 2);
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
}
function round1_(x) { return Math.round(x * 10) / 10; }

/** প্রশ্ন পড়তে কত সেকেন্ড লাগার কথা (প্রতি সেকেন্ডে ~২০ অক্ষর — দ্রুত পাঠক ধরে) */
function readSec_(q) {
  if (!q) return 3;
  const chars = String(q.text || "").length + (q.options || []).reduce(function (s, o) { return s + String(o).length; }, 0);
  return Math.max(2, chars / 20);
}

/** একটা চেষ্টার প্রশ্নভিত্তিক সময়: উত্তর দেওয়া প্রশ্নগুলোর [{qid, pos, dur, idle, n, read, coarse}] */
function attemptTiming_(a, order, answers, tele, qmap) {
  const rows = [];
  const answered = order.map(function (it, pos) { return { it: it, pos: pos, ans: answers[it.q], tl: tele[it.q] }; }).filter(function (x) { return x.ans; });
  const haveTele = answered.filter(function (x) { return x.tl && x.tl[0] !== null && x.tl[2] !== null; }).length >= Math.min(answered.length, 1) && answered.some(function (x) { return x.tl && x.tl[2] !== null; });
  if (haveTele) {
    answered.forEach(function (x) {
      const tl = x.tl;
      if (!tl || tl[0] === null || tl[2] === null) return;
      const dur = (tl[2] - tl[0]) / 1000;
      if (!(dur >= 0)) return;
      const first = tl[1] !== null ? tl[1] : tl[2];
      rows.push({ qid: x.it.q, pos: x.pos, dur: dur, idle: Math.max(0, (first - tl[0]) / 1000), n: tl[3] || 0, read: readSec_(qmap[x.it.q]), coarse: false });
    });
    return { rows: rows, hasTele: true };
  }
  // টেলিমেট্রি নেই — সার্ভার-গ্রহণের সময়ের ফাঁক থেকে মোটামুটি হিসাব (৫ সেকেন্ডের ধাপে, তাই অনুমান মাত্র)
  const seq = answered.slice().sort(function (x, y) { return x.ans.t - y.ans.t; });
  let prev = +a.startedAtMs;
  seq.forEach(function (x) {
    rows.push({ qid: x.it.q, pos: x.pos, dur: Math.max(0, (x.ans.t - prev) / 1000), idle: null, n: null, read: readSec_(qmap[x.it.q]), coarse: true });
    prev = x.ans.t;
  });
  return { rows: rows, hasTele: false };
}

/** কুইজের সব জমা-হওয়া চেষ্টা বিশ্লেষণ করে প্রত্যেকের ঝুঁকি % বের করে */
function analyzeQuiz_(quizId) {
  const quiz = quizById_(quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  finalizeExpired_(quizId);
  const qmap = questionMap_();
  const all = allAttempts_(quizId).list.filter(function (a) { return DONE_STATUSES.indexOf(a.status) >= 0; });
  const perQMode = quiz.perQuestionSec > 0;

  // ---- প্রতিটি চেষ্টার কাঁচা তথ্য ----
  const items = all.map(function (a) {
    const order = pj_(a.orderJson, []);
    const answers = pj_(a.answersJson, {});
    const tele = pj_(a.teleJson, {});
    const events = pj_(a.eventsJson, []);
    const timing = attemptTiming_(a, order, answers, tele, qmap);
    return { a: a, order: order, answers: answers, tele: tele, events: events, timing: timing };
  });

  // ---- প্রশ্নের কঠিনতা: কত শতাংশ ঠিক করেছে ----
  const qStat = {};
  items.forEach(function (it) {
    it.order.forEach(function (o) {
      const q = qmap[o.q];
      if (!q) return;
      const s = qStat[o.q] || (qStat[o.q] = { n: 0, ok: 0 });
      s.n++;
      if (it.answers[o.q] && it.answers[o.q].o === q.correct) s.ok++;
    });
  });
  const diff = function (qid) { const s = qStat[qid]; return s && s.n >= 5 ? s.ok / s.n : null; };

  // ---- ১) ছন্দ ও ২) নিষ্ক্রিয়তা: প্রত্যেকের নিজস্ব মান ----
  items.forEach(function (it) {
    const rows = it.timing.rows;
    const durs = rows.map(function (r) { return r.dur; }).filter(function (d) { return d > 0.3; });
    it.dur = { n: durs.length, avg: meanOf_(durs), cv: null, fastFrac: null };
    if (durs.length >= 8) {
      it.dur.cv = sdOf_(durs, it.dur.avg) / Math.max(0.5, it.dur.avg);
      it.dur.fastFrac = rows.filter(function (r) { return r.dur < Math.max(1.5, r.read * 0.35); }).length / rows.length;
    }
    it.idleN = null;
    const withIdle = rows.filter(function (r) { return r.idle !== null; });
    if (it.timing.hasTele && withIdle.length >= 8) {
      const idleCount = withIdle.filter(function (r) { return r.dur >= 8 && r.idle >= Math.max(6, r.dur * 0.5) && r.n <= 3; }).length;
      it.idleN = { count: idleCount, total: withIdle.length, frac: idleCount / withIdle.length };
    }
  });
  const medCv = medianOf_(items.filter(function (it) { return it.dur.cv !== null; }).map(function (it) { return it.dur.cv; }));
  const medIdle = medianOf_(items.filter(function (it) { return it.idleN; }).map(function (it) { return it.idleN.frac; }));

  // ---- ৩) কঠিন-সহজ অসঙ্গতি (Guttman error ratio) ----
  const ratios = [];
  items.forEach(function (it) {
    const list = [];
    it.order.forEach(function (o) {
      const p = diff(o.q);
      const q = qmap[o.q];
      if (p === null || !q) return;
      list.push({ p: p, y: it.answers[o.q] && it.answers[o.q].o === q.correct ? 1 : 0 });
    });
    it.fit = null;
    if (list.length < 8) return;
    const s = list.reduce(function (x, e) { return x + e.y; }, 0);
    if (s < 2 || list.length - s < 2) return;
    list.sort(function (x, y) { return y.p - x.p; }); // সহজ থেকে কঠিন
    let zeros = 0, ge = 0, hardOk = 0, easyWrong = 0;
    list.forEach(function (e) {
      if (e.y === 0) { zeros++; if (e.p > 0.7) easyWrong++; }
      else { ge += zeros; if (e.p < 0.35) hardOk++; }
    });
    it.fit = { ratio: ge / (s * (list.length - s)), hardOk: hardOk, easyWrong: easyWrong };
    ratios.push(it.fit.ratio);
  });
  const fitMean = meanOf_(ratios);
  const fitSd = sdOf_(ratios, fitMean);

  // ---- ৪) একই ভুল উত্তর + কাছাকাছি সময়ে জমা ----
  const wrongDist = {}; // প্রশ্ন → { ভুল-অপশন: কতজন বেছেছে }
  items.forEach(function (it) {
    it.order.forEach(function (o) {
      const q = qmap[o.q];
      const ans = it.answers[o.q];
      if (!q || !ans || ans.o === q.correct) return;
      const d = wrongDist[o.q] || (wrongDist[o.q] = {});
      d[ans.o] = (d[ans.o] || 0) + 1;
    });
  });
  const chanceSame = function (qid) { // দুজন স্বাধীনভাবে ভুল করলে একই ভুল অপশন বাছার সম্ভাবনা
    const d = wrongDist[qid] || {};
    const ks = Object.keys(d);
    const w = ks.reduce(function (s, k) { return s + d[k]; }, 0);
    return w ? ks.reduce(function (s, k) { return s + (d[k] / w) * (d[k] / w); }, 0) : 0.34;
  };
  const groups = {};
  items.forEach(function (it, i) {
    it.order.forEach(function (o) {
      const q = qmap[o.q];
      const ans = it.answers[o.q];
      if (!q || !ans || ans.o === q.correct) return;
      const key = o.q + "|" + ans.o;
      (groups[key] || (groups[key] = [])).push(i);
    });
  });
  const pairCount = {};
  Object.keys(groups).forEach(function (k) {
    const g = groups[k];
    if (g.length < 2 || g.length > 60) return; // জনপ্রিয় ভুল অপশন (অনেকেই বেছেছে) — আলাদা করে সন্দেহ নয়
    for (let x = 0; x < g.length; x++) for (let y = x + 1; y < g.length; y++) {
      const pk = Math.min(g[x], g[y]) + "_" + Math.max(g[x], g[y]);
      pairCount[pk] = (pairCount[pk] || 0) + 1;
    }
  });
  const pairs = [];
  items.forEach(function (it) { it.match = null; });
  Object.keys(pairCount).forEach(function (pk) {
    if (pairCount[pk] < 3) return;
    const ij = pk.split("_");
    const x = items[+ij[0]], y = items[+ij[1]];
    let common = 0, bothWrong = 0, expSame = 0, varSame = 0;
    const inY = {};
    y.order.forEach(function (z) { inY[z.q] = 1; });
    x.order.forEach(function (o) {
      if (!inY[o.q]) return;
      common++;
      const q = qmap[o.q];
      if (q && x.answers[o.q] && y.answers[o.q] && x.answers[o.q].o !== q.correct && y.answers[o.q].o !== q.correct) {
        bothWrong++;
        const c = chanceSame(o.q);
        expSame += c;
        varSame += c * (1 - c);
      }
    });
    const idw = pairCount[pk];
    const z = varSame > 0 ? (idw - expSame) / Math.sqrt(varSame) : 0; // কাকতালের তুলনায় কতটা অস্বাভাবিক
    const timeDiff = Math.abs((+x.a.submittedAtMs || 0) - (+y.a.submittedAtMs || 0)) / 1000;
    let strength = idw >= 4 ? clamp01_((z - 2) / 3) : 0;
    if (timeDiff <= 15 && strength > 0) strength = Math.min(1, strength + 0.25);
    if (strength <= 0) return;
    const rec = { a: x, b: y, idw: idw, bothWrong: bothWrong, common: common, timeDiff: Math.round(timeDiff), strength: strength };
    pairs.push(rec);
    [[x, y], [y, x]].forEach(function (pr) {
      if (!pr[0].match || pr[0].match.strength < strength) pr[0].match = { strength: strength, partner: String(pr[1].a.name), idw: idw, timeDiff: Math.round(timeDiff) };
    });
  });
  pairs.sort(function (p, q) { return q.strength - p.strength; });

  // ---- ৬) একই ডিভাইস/নেটওয়ার্ক ----
  const byFp = {}, byIp = {};
  items.forEach(function (it) {
    const rid = String(it.a.registrationId);
    if (it.a.fp) { const g = byFp[it.a.fp] || (byFp[it.a.fp] = {}); g[rid] = String(it.a.name); }
    if (it.a.ip) { const g = byIp[it.a.ip] || (byIp[it.a.ip] = {}); g[rid] = String(it.a.name); }
  });
  const deviceGroups = Object.keys(byFp).filter(function (k) { return Object.keys(byFp[k]).length >= 2; }).map(function (k) { return { names: Object.keys(byFp[k]).map(function (r) { return byFp[k][r]; }) }; });
  const ipGroups = Object.keys(byIp).filter(function (k) { return Object.keys(byIp[k]).length >= 4; }).map(function (k) { return { count: Object.keys(byIp[k]).length, names: Object.keys(byIp[k]).slice(0, 8).map(function (r) { return byIp[k][r]; }) }; });

  // ---- র‍্যাংক (বর্তমান নম্বর ও সময় অনুযায়ী) ----
  const ranked = items.slice().sort(function (x, y) { return (+y.a.score || 0) - (+x.a.score || 0) || (+x.a.timeMs || 0) - (+y.a.timeMs || 0) || (+x.a.startedAtMs || 0) - (+y.a.startedAtMs || 0); });
  const rankOf = {};
  ranked.forEach(function (it, i) { rankOf[it.a.id] = i + 1; });

  // ---- চূড়ান্ত স্কোর ----
  const rows = items.map(function (it) {
    const a = it.a;
    const S = { rhythm: null, idle: null, fit: null, match: null, focus: null, device: null };
    const why = [];

    if (it.dur.cv !== null) {
      const cvAbs = clamp01_((0.30 - it.dur.cv) / 0.20);
      const cvRel = medCv > 0 ? clamp01_((medCv - it.dur.cv) / (0.5 * medCv)) : 0;
      let cvScore = Math.min(cvAbs, cvRel);
      if (perQMode) cvScore *= 0.5; // প্রশ্ন-ভিত্তিক সময়ে সবারই সময় কাছাকাছি হয়
      const fastScore = clamp01_((it.dur.fastFrac - 0.15) / 0.5);
      S.rhythm = Math.max(cvScore, fastScore);
      if (cvScore >= 0.4) why.push("সব প্রশ্নে প্রায় সমান সময় নিয়েছে (সময়ের বিচ্যুতি মাত্র " + Math.round(it.dur.cv * 100) + "%)");
      if (fastScore >= 0.4) why.push(Math.round(it.dur.fastFrac * 100) + "% প্রশ্নে পড়ার সময়ের চেয়েও দ্রুত উত্তর দিয়েছে");
    }
    if (it.idleN) {
      const abs = clamp01_((it.idleN.frac - 0.25) / 0.5);
      const rel = clamp01_((it.idleN.frac - medIdle) / 0.3);
      S.idle = Math.min(abs, rel);
      if (S.idle >= 0.4) why.push(it.idleN.count + "/" + it.idleN.total + "টি প্রশ্নে অনেকক্ষণ কোনো নড়াচড়া ছাড়া হঠাৎ উত্তর");
    }
    if (it.fit && ratios.length >= 10 && fitSd > 0.02) {
      const z = (it.fit.ratio - fitMean) / fitSd;
      S.fit = Math.min(clamp01_((z - 2) / 1.5), clamp01_((it.fit.ratio - 0.25) / 0.25));
      if (S.fit >= 0.4) why.push("কঠিন " + it.fit.hardOk + "টি ঠিক, অথচ সহজ " + it.fit.easyWrong + "টি ভুল — উত্তরের ধরন অস্বাভাবিক");
    }
    S.match = it.match ? it.match.strength : (pairs.length || items.length >= 10 ? 0 : null);
    if (it.match && it.match.strength >= 0.4) why.push("‘" + it.match.partner + "’-এর সাথে " + it.match.idw + "টি একই ভুল উত্তর" + (it.match.timeDiff <= 15 ? " ও কাছাকাছি সময়ে (" + it.match.timeDiff + " সে.) জমা" : ""));

    const ev = it.events;
    const cnt = function (ty) { return ev.filter(function (e) { return e.type === ty; }).length; };
    let fsOutSec = 0;
    ev.forEach(function (e) { if (e.type === "fsback") fsOutSec += parseInt(e.detail, 10) || 0; });
    const raw = (+a.tab || 0) * 0.3 + (+a.shot || 0) * 0.5 + (+a.fsexit || 0) * 0.15 + (+a.devtools || 0) * 0.5 + (+a.copy || 0) * 0.1 +
      (+a.rightclick || 0) * 0.05 + (+a.resumes || 0) * 0.15 + cnt("late") * 0.3 + cnt("devchg") * 0.5 + Math.min(1, fsOutSec / 120) * 0.5;
    S.focus = clamp01_(raw / 1.5);
    if (S.focus >= 0.3) {
      const parts = [];
      if (+a.tab) parts.push("ট্যাব-বদল " + a.tab);
      if (+a.fsexit) parts.push("ফুলস্ক্রিন ছেড়েছে " + a.fsexit + " বার" + (fsOutSec ? " (মোট " + fsOutSec + " সে.)" : ""));
      if (+a.shot) parts.push("স্ক্রিনশট-চেষ্টা " + a.shot);
      if (+a.devtools) parts.push("ডেভটুল " + a.devtools);
      if (+a.resumes) parts.push("পুনঃপ্রবেশ " + a.resumes);
      if (cnt("late")) parts.push("সময়ের পরে আসা উত্তর " + cnt("late"));
      if (cnt("devchg")) parts.push("পরীক্ষার মাঝে ডিভাইস বদল");
      why.push("নিয়ম-সংক্রান্ত ঘটনা: " + parts.join(", "));
    }

    S.device = (a.fp || a.ip) ? 0 : null;
    if (a.fp && byFp[a.fp] && Object.keys(byFp[a.fp]).length >= 2) {
      const sameNet = a.ip && byIp[a.ip] && Object.keys(byIp[a.ip]).length >= 2;
      S.device = sameNet || !a.ip ? 1 : 0.6;
      why.push("একই ডিভাইস-পরিচিতি থেকে আরও " + (Object.keys(byFp[a.fp]).length - 1) + " জন পরীক্ষা দিয়েছে" + (sameNet ? " (একই নেটওয়ার্কেও)" : " — একই মডেলের ফোনেও মিলতে পারে"));
    }
    else if (a.ip && byIp[a.ip] && Object.keys(byIp[a.ip]).length >= 4) { S.device = 0.3; why.push("একই নেটওয়ার্ক (আইপি) থেকে " + Object.keys(byIp[a.ip]).length + " জন — স্কুল/বাসার ওয়াইফাই হলে স্বাভাবিক"); }

    let num = 0, den = 0;
    Object.keys(RISK_WEIGHTS).forEach(function (k) {
      if (S[k] === null) return;
      num += RISK_WEIGHTS[k] * S[k];
      den += RISK_WEIGHTS[k];
    });
    const composite = Math.round(100 * num / Math.max(den, 60)); // কম সংকেতে বাড়াবাড়ি রুখতে হরের নিচের সীমা ৬০
    // একটিমাত্র সংকেত খুব জোরালো হলে (যেমন একই ভুল উত্তর বারবার, বা একই ডিভাইস) ওজনে চাপা না পড়ে রিভিউ-তালিকায় ওঠে
    let floor = 0;
    if (S.match !== null && S.match >= 0.7) floor = Math.max(floor, RISK_HIGH);
    else if (S.match !== null && S.match >= 0.4) floor = Math.max(floor, RISK_MID + 5);
    if (S.device !== null && S.device >= 1) floor = Math.max(floor, RISK_MID + 5);
    if (S.focus >= 0.8) floor = Math.max(floor, RISK_MID + 10);
    const risk = Math.max(composite, floor);
    if (risk > composite) why.push("একটি সংকেত খুবই জোরালো, তাই রিভিউ-তালিকায় তোলা হয়েছে");
    return {
      id: a.id, name: String(a.name), className: String(a.className), institution: String(a.institution), phone: normPhone_(a.phone),
      status: a.status, score: +a.score || 0, rawScore: a.rawScore === "" || a.rawScore === undefined ? null : +a.rawScore,
      penalty: +a.penalty || 0, penaltyNote: String(a.penaltyNote || ""), correct: +a.correct || 0, wrong: +a.wrong || 0, unanswered: +a.unanswered || 0,
      timeMs: +a.timeMs || 0, rank: rankOf[a.id], risk: risk, level: risk >= RISK_HIGH ? "high" : risk >= RISK_MID ? "mid" : "low",
      coverage: Math.round(den), hasTele: it.timing.hasTele,
      signals: Object.keys(S).reduce(function (o, k) { o[k] = S[k] === null ? null : Math.round(S[k] * 100) / 100; return o; }, {}),
      reasons: why, reviewStatus: String(a.reviewStatus || ""), reviewNote: String(a.reviewNote || ""),
      avgSec: round1_(it.dur.avg), cv: it.dur.cv === null ? null : Math.round(it.dur.cv * 100) / 100,
      counters: { tab: +a.tab || 0, shot: +a.shot || 0, fsexit: +a.fsexit || 0, devtools: +a.devtools || 0, copy: +a.copy || 0, resumes: +a.resumes || 0 },
    };
  });

  return {
    quiz: quiz, rows: rows,
    alerts: {
      devices: deviceGroups, ips: ipGroups,
      pairs: pairs.slice(0, 20).map(function (p) { return { a: String(p.a.a.name), b: String(p.b.a.name), identicalWrong: p.idw, bothWrong: p.bothWrong, common: p.common, timeDiffSec: p.timeDiff, strength: Math.round(p.strength * 100) / 100 }; }),
    },
    meta: { total: rows.length, noTele: rows.filter(function (r) { return !r.hasTele; }).length, perQMode: perQMode, fitReady: ratios.length >= 10, medianCv: Math.round(medCv * 100) / 100 },
  };
}

/** ফলাফল/সনদ প্রকাশের আগে বাকি কাজের তালিকা */
function publishCheck_(quizId) {
  const r = analyzeQuiz_(quizId);
  if (r.error) return r;
  const quiz = r.quiz;
  const all = allAttempts_(quizId).list;
  const rows = r.rows;
  const topN = Math.max(3, Math.min(rows.length, +quiz.certWinners || 3));
  const top = rows.slice().sort(function (x, y) { return x.rank - y.rank; }).slice(0, topN);
  const slots = slotsOf_(quiz);
  const pendingViva = all.filter(function (a) { return (a.status === "cancelled" || a.status === "auto_submitted") && String(a.vivaStatus) === "pending"; });
  return {
    inProgress: all.filter(function (a) { return a.status === "in_progress"; }).length,
    highUnreviewed: rows.filter(function (x) { return x.level === "high" && x.reviewStatus !== "cleared"; }).length,
    midUnreviewed: rows.filter(function (x) { return x.level === "mid" && x.reviewStatus === ""; }).length,
    flagged: rows.filter(function (x) { return x.reviewStatus === "flagged"; }).length,
    topN: topN,
    winnersUncleared: top.filter(function (x) { return x.reviewStatus !== "cleared"; }).length,
    winnersRisky: top.filter(function (x) { return x.level !== "low" && x.reviewStatus !== "cleared"; }).map(function (x) { return x.name; }),
    vivaPending: pendingViva.length,
    vivaNoSlot: slots.length ? pendingViva.filter(function (a) { return !slotFor_(quiz, a); }).length : 0,
    total: rows.length,
  };
}


/* =====================================================================
 * ফিডব্যাক ফর্ম (অ্যাডমিন প্রশ্ন বানায়; শিক্ষার্থী MCQ + মতামত লেখে) ও প্রশ্ন-বিশ্লেষণ
 * ===================================================================== */

function feedbackSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName("Feedback");
  if (!sh) sh = ss.insertSheet("Feedback");
  ensureHeaders_(sh, FEEDBACK_HEADERS);
  return sh;
}

/** মতামত দেওয়ার যোগ্য: পরীক্ষা দিয়ে শেষ করেছে (চলমান বা রিসেট নয়) */
function feedbackEligible_(regId, quizId) {
  return attemptsForReg_(regId).some(function (c) { return String(c.a.quizId) === String(quizId) && c.a.status !== "in_progress"; });
}

function publicFeedbackQs_(quiz) {
  return quiz.feedbackQs.map(function (q) { return { id: q.id, type: q.type, text: q.text, options: q.options || [], required: !!q.required }; });
}

function feedbackForm_(reg, quizId) {
  const quiz = quizById_(quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  if (!quiz.feedbackOpen || !quiz.feedbackQs.length) return { error: "এই কুইজের মতামত-ফর্ম এখন চালু নেই" };
  if (!feedbackEligible_(reg.id, quizId)) return { error: "পরীক্ষা শেষ করার পর মতামত দেওয়া যাবে" };
  const sh = feedbackSheet_();
  const row = findRow_(sh, quizId + "|" + reg.id, 1);
  let mine = null;
  if (row > 0) {
    const hs = headers_(sh);
    mine = pj_(rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]).answersJson, {});
  }
  return { quizTitle: quiz.title, questions: publicFeedbackQs_(quiz), answers: mine || {}, submitted: !!mine };
}

function submitFeedback_(reg, b) {
  const quiz = quizById_(b.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  if (!quiz.feedbackOpen || !quiz.feedbackQs.length) return { error: "এই কুইজের মতামত-ফর্ম এখন চালু নেই" };
  if (!feedbackEligible_(reg.id, quiz.id)) return { error: "পরীক্ষা শেষ করার পর মতামত দেওয়া যাবে" };
  const inc = b.answers && typeof b.answers === "object" ? b.answers : {};
  const clean = {};
  for (let i = 0; i < quiz.feedbackQs.length; i++) {
    const q = quiz.feedbackQs[i];
    const v = inc[q.id];
    if (q.type === "mcq") {
      const k = parseInt(v, 10);
      if (isNaN(k) || k < 0 || k >= q.options.length) {
        if (q.required) return { error: "‘" + q.text + "’ — একটি উত্তর বেছে নিন" };
        continue;
      }
      clean[q.id] = k;
    } else {
      const s = String(v || "").replace(/\r/g, "").replace(/[ \t]+/g, " ").trim().slice(0, 1000);
      if (!s) {
        if (q.required) return { error: "‘" + q.text + "’ — আপনার মতামত লিখুন" };
        continue;
      }
      clean[q.id] = s.replace(/^[=+\-@]/, "'$&"); // শিটে সূত্র-ইনজেকশন ঠেকানো
    }
  }
  const sh = feedbackSheet_();
  const key = quiz.id + "|" + reg.id;
  const now = new Date().toISOString();
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const row = findRow_(sh, key, 1);
    const hs = headers_(sh);
    if (row > 0) {
      sh.getRange(row, hs.indexOf("answersJson") + 1).setValue(JSON.stringify(clean));
      sh.getRange(row, hs.indexOf("updatedAt") + 1).setValue(now);
    } else {
      appendByHeaders_(sh, { key: key, quizId: quiz.id, registrationId: reg.id, name: reg.name, className: reg.className, institution: reg.institution, phone: normPhone_(reg.phone), answersJson: JSON.stringify(clean), createdAt: now, updatedAt: now }, true);
    }
  } finally {
    lock.releaseLock();
  }
  return { saved: true };
}

/** অ্যাডমিন: মতামত-প্রশ্ন সংরক্ষণ */
function feedbackSave_(b) {
  const sh = getSheet_("Quizzes");
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = findRow_(sh, b.quizId);
  if (row < 0) return { error: "কুইজ পাওয়া যায়নি" };
  const raw = Array.isArray(b.questions) ? b.questions : [];
  if (raw.length > 20) return { error: "সর্বোচ্চ ২০টি প্রশ্ন রাখা যায়" };
  const out = [];
  const seen = {};
  for (let i = 0; i < raw.length; i++) {
    const q = raw[i] || {};
    const type = q.type === "text" ? "text" : "mcq";
    const text = String(q.text || "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (text.length < 3) return { error: "প্রশ্ন " + (i + 1) + ": প্রশ্নের লেখা দিন" };
    let options = [];
    if (type === "mcq") {
      options = (Array.isArray(q.options) ? q.options : []).map(function (o) { return String(o || "").replace(/\s+/g, " ").trim().slice(0, 100); }).filter(Boolean);
      if (options.length < 2 || options.length > 8) return { error: "প্রশ্ন " + (i + 1) + ": ২ থেকে ৮টি অপশন দিন" };
    }
    let id = String(q.id || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 12);
    if (!id || seen[id]) id = uuid_().replace(/-/g, "").slice(0, 8);
    seen[id] = 1;
    out.push({ id: id, type: type, text: text, options: options, required: !!q.required });
  }
  const hs = headers_(sh);
  const set = function (k, v) { const c = sh.getRange(row, hs.indexOf(k) + 1); c.setNumberFormat("@"); c.setValue(v); };
  set("feedbackQs", JSON.stringify(out));
  set("feedbackOpen", b.open && out.length ? "TRUE" : "FALSE");
  return { count: out.length, open: !!(b.open && out.length), questions: out };
}

function feedbackAdminGet_(quizId) {
  const quiz = quizById_(quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  return { title: quiz.title, open: quiz.feedbackOpen, questions: quiz.feedbackQs };
}

/** অ্যাডমিন: ফিডব্যাকের ফলাফল — MCQ-তে অপশনভিত্তিক গণনা ও %, লেখা মতামত, কে কে দিয়েছে */
function feedbackResults_(quizId) {
  const quiz = quizById_(quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  const sh = feedbackSheet_();
  const rows = sheetObjects_(sh).filter(function (r) { return String(r.quizId) === String(quizId); });
  const resp = rows.map(function (r) { return { r: r, ans: pj_(r.answersJson, {}) }; });
  const eligible = allAttempts_(quizId).list.filter(function (a) { return a.status !== "in_progress" && a.status !== "reset"; }).length;
  const questions = quiz.feedbackQs.map(function (q) {
    if (q.type === "mcq") {
      const counts = q.options.map(function () { return 0; });
      let answered = 0;
      resp.forEach(function (x) { const v = x.ans[q.id]; if (typeof v === "number" && counts[v] !== undefined) { counts[v]++; answered++; } });
      return {
        id: q.id, type: "mcq", text: q.text, required: !!q.required, answered: answered,
        options: q.options.map(function (o, i) { return { text: o, count: counts[i], pct: answered ? Math.round(counts[i] * 1000 / answered) / 10 : 0 }; }),
      };
    }
    const texts = [];
    resp.forEach(function (x) {
      const v = x.ans[q.id];
      if (typeof v === "string" && v) texts.push({ text: v, name: String(x.r.name), className: String(x.r.className), institution: String(x.r.institution), phone: normPhone_(x.r.phone), at: String(x.r.updatedAt || x.r.createdAt) });
    });
    return { id: q.id, type: "text", text: q.text, required: !!q.required, answered: texts.length, texts: texts };
  });
  return {
    quiz: { id: quiz.id, title: quiz.title, open: quiz.feedbackOpen },
    total: resp.length, eligible: eligible,
    respondents: resp.map(function (x) { return { name: String(x.r.name), className: String(x.r.className), institution: String(x.r.institution), phone: normPhone_(x.r.phone), at: String(x.r.updatedAt || x.r.createdAt) }; })
      .sort(function (a, b) { return a.at < b.at ? 1 : -1; }),
    questions: questions,
  };
}

/** প্রশ্ন-বিশ্লেষণ: প্রতিটি প্রশ্নে কোন অপশনে কত %, ঠিক/ভুল/উত্তর-না-দেওয়া কত % (গণ্য-হওয়া সব শিক্ষার্থীর ভিত্তিতে) */
function questionStats_(quizId) {
  const quiz = quizById_(quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  finalizeExpired_(quizId);
  const qmap = questionMap_();
  const list = allAttempts_(quizId).list.filter(isDone_);
  const stat = {};
  list.forEach(function (a) {
    const answers = pj_(a.answersJson, {});
    pj_(a.orderJson, []).forEach(function (o) {
      const q = qmap[o.q];
      if (!q) return;
      const s = stat[o.q] || (stat[o.q] = { assigned: 0, answered: 0, right: 0, wrong: 0, opts: q.options.map(function () { return 0; }) });
      s.assigned++;
      const ans = answers[o.q];
      if (!ans) return;
      s.answered++;
      if (ans.o >= 0 && ans.o < s.opts.length) s.opts[ans.o]++;
      if (ans.o === q.correct) s.right++; else s.wrong++;
    });
  });
  const pct = function (n, d) { return d ? Math.round(n * 1000 / d) / 10 : 0; };
  const rows = Object.keys(stat).map(function (qid) {
    const q = qmap[qid];
    const s = stat[qid];
    return {
      id: qid, text: String(q.text), correct: q.correct, assigned: s.assigned, answered: s.answered, unanswered: s.assigned - s.answered,
      right: s.right, wrong: s.wrong, pRight: pct(s.right, s.assigned), pWrong: pct(s.wrong, s.assigned), pUnanswered: pct(s.assigned - s.answered, s.assigned),
      options: q.options.map(function (o, i) { return { text: String(o), count: s.opts[i], pct: pct(s.opts[i], s.assigned), correct: i === q.correct }; }),
    };
  });
  const tot = rows.reduce(function (m, r) { m.a += r.assigned; m.r += r.right; m.w += r.wrong; m.u += r.unanswered; return m; }, { a: 0, r: 0, w: 0, u: 0 });
  return {
    quiz: { id: quiz.id, title: quiz.title }, students: list.length, rows: rows,
    overall: { pRight: pct(tot.r, tot.a), pWrong: pct(tot.w, tot.a), pUnanswered: pct(tot.u, tot.a) },
  };
}

function riskReview_(quizId) {
  const r = analyzeQuiz_(quizId);
  if (r.error) return r;
  const rows = r.rows.slice().sort(function (x, y) { return y.risk - x.risk || x.rank - y.rank; });
  const count = function (lv) { return rows.filter(function (x) { return x.level === lv; }).length; };
  return {
    quiz: { id: r.quiz.id, title: r.quiz.title, certWinners: r.quiz.certWinners, perQuestionSec: r.quiz.perQuestionSec, negative: r.quiz.negative, marksPerQuestion: r.quiz.marksPerQuestion, questionCount: r.quiz.questionCount },
    rows: rows, alerts: r.alerts, meta: r.meta,
    summary: { total: rows.length, high: count("high"), mid: count("mid"), low: count("low"), penalized: rows.filter(function (x) { return x.penalty > 0; }).length, flagged: rows.filter(function (x) { return x.reviewStatus === "flagged"; }).length, cleared: rows.filter(function (x) { return x.reviewStatus === "cleared"; }).length },
    thresholds: { high: RISK_HIGH, mid: RISK_MID }, weights: RISK_WEIGHTS,
  };
}

/** একজনের প্রশ্নভিত্তিক সময়-রেখা: কোন প্রশ্নে কত সেকেন্ড, নড়াচড়া, কঠিনতা ও সঠিক/ভুল */
function reviewDetail_(attemptId) {
  const ctx = loadAttempt_(attemptId);
  if (!ctx) return { error: "চেষ্টাটি পাওয়া যায়নি" };
  const a = ctx.a;
  const qmap = questionMap_();
  const order = pj_(a.orderJson, []);
  const answers = pj_(a.answersJson, {});
  const tele = pj_(a.teleJson, {});
  const timing = attemptTiming_(a, order, answers, tele, qmap);
  const byQid = {};
  timing.rows.forEach(function (r) { byQid[r.qid] = r; });
  const stat = {};
  allAttempts_(a.quizId).list.filter(isDone_).forEach(function (x) {
    pj_(x.orderJson, []).forEach(function (o) {
      const q = qmap[o.q];
      if (!q) return;
      const s = stat[o.q] || (stat[o.q] = { n: 0, ok: 0 });
      s.n++;
      const ans = pj_(x.answersJson, {})[o.q];
      if (ans && ans.o === q.correct) s.ok++;
    });
  });
  const rows = order.map(function (o, pos) {
    const q = qmap[o.q];
    const ans = answers[o.q];
    const tr = byQid[o.q];
    const tl = tele[o.q];
    const st = stat[o.q];
    return {
      pos: pos + 1, text: q ? String(q.text).slice(0, 90) : "", answered: !!ans, correct: ans && q ? ans.o === q.correct : null,
      dur: tr ? round1_(tr.dur) : null, idle: tr && tr.idle !== null ? round1_(tr.idle) : null, n: tr && tr.n !== null ? tr.n : null, read: tr ? round1_(tr.read) : round1_(readSec_(q)),
      shownAt: tl && tl[0] !== null ? round1_(tl[0] / 1000) : null, p: st && st.n >= 5 ? Math.round(st.ok / st.n * 100) : null,
    };
  });
  return { rows: rows, events: pj_(a.eventsJson, []), coarse: !timing.hasTele, fp: String(a.fp || "").slice(0, 8), ip: String(a.ip || "") };
}

/** নম্বর কাটা (বা ফেরত দেওয়া): rawScore আসল নম্বর রাখে, score = rawScore − penalty; র‍্যাংক/বিজয়ী/সনদ/ফলাফল-ইমেইল সবই score থেকে হিসাব হয় */
function setPenalty_(b) {
  const ctx = loadAttempt_(b.attemptId);
  if (!ctx) return { error: "চেষ্টাটি পাওয়া যায়নি" };
  const a = ctx.a;
  if (!isDone_(a)) return { error: "শুধু জমা-হওয়া পরীক্ষায় নম্বর কাটা যায় (চলমান বা বাতিল নয়)" };
  const quiz = quizById_(a.quizId);
  const total = pj_(a.orderJson, []).length * (quiz ? quiz.marksPerQuestion : 1);
  const pen = Math.round((+b.penalty) * 100) / 100;
  if (!isFinite(pen) || pen < 0) return { error: "কাটার নম্বর ০ বা তার বেশি হতে হবে (০ দিলে কর্তন ফেরত যায়)" };
  if (pen > total) return { error: "মোট নম্বর (" + total + ") এর বেশি কাটা যাবে না" };
  const note = String(b.note || "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (pen > 0 && !note) return { error: "কেন নম্বর কাটা হচ্ছে — কারণটি লিখুন (অডিট লগে থাকবে)" };
  ensureHeaders_(getSheet_("Attempts"), ATTEMPT_HEADERS);
  const ctx2 = loadAttempt_(b.attemptId);
  const x = ctx2.a;
  const raw = x.rawScore === "" || x.rawScore === undefined || x.rawScore === null ? +x.score || 0 : +x.rawScore;
  const before = +x.score || 0;
  x.rawScore = raw;
  x.penalty = pen;
  x.penaltyNote = pen > 0 ? note : "";
  x.score = Math.round((raw - pen) * 100) / 100;
  saveAttempt_(ctx2);
  cacheDrop_(["win_" + String(x.quizId)]);
  return { score: x.score, before: before, rawScore: raw, penalty: pen, name: String(x.name) };
}

function setReviewMark_(b) {
  const ctx = loadAttempt_(b.attemptId);
  if (!ctx) return { error: "চেষ্টাটি পাওয়া যায়নি" };
  const st = String(b.status || "");
  if (["", "cleared", "flagged"].indexOf(st) < 0) return { error: "অবস্থা ঠিক নেই" };
  ensureHeaders_(getSheet_("Attempts"), ATTEMPT_HEADERS);
  const ctx2 = loadAttempt_(b.attemptId);
  ctx2.a.reviewStatus = st;
  ctx2.a.reviewNote = String(b.note || "").replace(/\s+/g, " ").trim().slice(0, 200);
  saveAttempt_(ctx2);
  return { name: String(ctx2.a.name), status: st };
}


/* =====================================================================
 * ভাইভা — যারা বাতিল হয়েছে বা নিয়ম ভঙ্গে অটো-জমা (সাসপেন্ড) হয়েছে তাদের জন্য
 * কুইজে আগে থেকে গুগল মিট লিংক ঠিক করা থাকে; বাতিল/অটো-জমা হলে মেইল যায়।
 * ভাইভার পর অ্যাডমিন নম্বর দিলে তারা মূল ফলাফল-তালিকায় ঢোকে (নামের পাশে ‘ভাইভা’)।
 * vivaStatus: "" (ভাইভা-ধারা নেই) | "pending" (অপেক্ষায়) | "done" (নম্বর দেওয়া) | "absent" (অনুপস্থিত — পরীক্ষা বাতিল)
 * ===================================================================== */


/* ---------- ভাইভার স্লট ---------- */
function slotsOf_(quiz) { return Array.isArray(quiz.vivaSlots) ? quiz.vivaSlots : []; }

/** একজনের ভাইভার সময়/লিংক। স্লট-ব্যবস্থা থাকলে বরাদ্দ স্লট (না থাকলে null); না থাকলে কুইজের একক সময়/লিংক */
function slotFor_(quiz, a) {
  const slots = slotsOf_(quiz);
  if (!slots.length) return { id: "", at: quiz.vivaAt, link: quiz.vivaLink };
  const s = slots.filter(function (x) { return x.id === String(a.vivaSlot || ""); })[0];
  return s ? { id: s.id, at: s.at, link: s.link || quiz.vivaLink } : null;
}

/** বাতিল/অটো-জমা হওয়াদের ঘটনার ক্রমে (আগে যে, তার আগে) প্রথম স্লট থেকে ভরাট করে; ভরলে পরের স্লট। ফেরত: নতুন বরাদ্দ সংখ্যা */
function assignVivaSlots_(quizId) {
  const quiz = quizById_(quizId);
  if (!quiz) return 0;
  const slots = slotsOf_(quiz).slice().sort(function (x, y) { return new Date(x.at) - new Date(y.at); });
  if (!slots.length) return 0;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    ensureHeaders_(getSheet_("Attempts"), ATTEMPT_HEADERS);
    const data = allAttempts_(quizId);
    const col = data.hs.indexOf("vivaSlot") + 1;
    if (col < 1) return 0;
    const cand = data.list.filter(function (a) {
      return (a.status === "cancelled" || a.status === "auto_submitted") && String(a.vivaStatus || "") !== "";
    }).sort(function (x, y) { return (+x.submittedAtMs || 0) - (+y.submittedAtMs || 0); });
    const valid = {}, used = {};
    slots.forEach(function (s) { valid[s.id] = 1; used[s.id] = 0; });
    cand.forEach(function (a) { const id = String(a.vivaSlot || ""); if (id && valid[id]) used[id]++; });
    const ash = getSheet_("Attempts");
    let n = 0;
    cand.forEach(function (a) {
      const id = String(a.vivaSlot || "");
      if (id && valid[id]) return;
      for (let i = 0; i < slots.length; i++) {
        if (used[slots[i].id] < slots[i].cap) { used[slots[i].id]++; ash.getRange(a._row, col).setValue(slots[i].id); n++; return; }
      }
    });
    return n;
  } finally {
    lock.releaseLock();
  }
}

/** একজনকে হাতে অন্য স্লটে সরানো ("" = বরাদ্দ তুলে নেওয়া) */
function vivaAssign_(b) {
  const ctx = loadAttempt_(b.attemptId);
  if (!ctx) return { error: "চেষ্টাটি পাওয়া যায়নি" };
  const quiz = quizById_(ctx.a.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  const slotId = String(b.slotId || "");
  const slots = slotsOf_(quiz);
  if (slotId) {
    const s = slots.filter(function (x) { return x.id === slotId; })[0];
    if (!s) return { error: "স্লট পাওয়া যায়নি" };
    const used = allAttempts_(quiz.id).list.filter(function (a) { return String(a.vivaSlot || "") === slotId && a.id !== ctx.a.id && (a.status === "cancelled" || a.status === "auto_submitted") && String(a.vivaStatus || "") !== ""; }).length;
    if (used >= s.cap) return { error: "এই স্লট পূর্ণ (" + s.cap + " জন) — আগে ধারণক্ষমতা বাড়ান বা অন্য স্লট বেছে নিন" };
  }
  ensureHeaders_(getSheet_("Attempts"), ATTEMPT_HEADERS);
  const ctx2 = loadAttempt_(b.attemptId);
  ctx2.a.vivaSlot = slotId;
  ctx2.a.vivaMailedAt = ""; // স্লট বদলেছে — নতুন মেইল দরকার
  saveAttempt_(ctx2);
  return { name: String(ctx2.a.name), slotId: slotId };
}

function vivaReasonText_(a) {
  return a.status === "cancelled"
    ? "সন্দেহজনক কার্যকলাপ শনাক্ত হওয়ায় আয়োজকরা আপনার পরীক্ষা বাতিল করেছেন"
    : "পরীক্ষার নিয়ম ভঙ্গ (যেমন বারবার ট্যাব/উইন্ডো পরিবর্তন) শনাক্ত হওয়ায় আপনার পরীক্ষা স্বয়ংক্রিয়ভাবে জমা (সাসপেন্ড) হয়েছে";
}

function escHtml_(s) { return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

/** ভাইভার আমন্ত্রণ-মেইল; সফল হলে true */
function sendVivaInvite_(a, quiz) {
  if (!quiz.vivaLink) return false;
  const slot = slotFor_(quiz, a);
  if (!slot) return false; // স্লট এখনো বরাদ্দ হয়নি
  const sh = getSheet_("Registrations");
  const row = findRow_(sh, a.registrationId);
  if (row < 0) return false;
  const hs = headers_(sh);
  const reg = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
  const when = slot.at ? bnDateTime_(slot.at) : "";
  const link = escHtml_(slot.link || quiz.vivaLink);
  return sendMailSafe_(
    reg.email,
    "নববর্ষ কুইজ-২০২৭ — আপনার ভাইভার সময় ও লিংক",
    mailLayout_("ভাইভায় অংশ নিন", [
      "প্রিয় " + escHtml_(reg.name) + ", ‘" + escHtml_(quiz.title) + "’ কুইজে " + vivaReasonText_(a) + "।",
      "তাই আপনার <b>ভাইভা</b> নেওয়া হবে" + (when ? " — সময়: <b>" + when + "</b> (বাংলাদেশ সময়)" : "") + "।",
      '<a href="' + link + '" style="background:#d81b60;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">Google Meet-এ যুক্ত হোন</a><br><span style="font-size:12px;color:#666">' + link + "</span>",
      quiz.vivaNote ? escHtml_(quiz.vivaNote) : "",
      "<b>নির্ধারিত সময়ে এই লিংকে যুক্ত হয়ে ভাইভা না দিলে আপনার পরীক্ষা বাতিল বলে গণ্য হবে</b> এবং ফলাফল-তালিকায় আপনার নাম থাকবে না। ভাইভা শেষে আয়োজকরা আপনার নম্বর দেবেন।",
    ].filter(Boolean), false)
  );
}

function vivaTotal_(quiz, a) {
  return Math.round(pj_(a.orderJson, []).length * quiz.marksPerQuestion * 100) / 100 || quiz.questionCount * quiz.marksPerQuestion;
}

function vivaList_(quizId) {
  const quiz = quizById_(quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  finalizeExpired_(quizId);
  assignVivaSlots_(quizId); // স্লটে জায়গা থাকলে অপেক্ষমাণরা বসে যায়
  const regs = {};
  sheetObjects_(getSheet_("Registrations")).forEach(function (r) { regs[r.id] = r; });
  const list = allAttempts_(quizId).list.filter(function (a) {
    return a.status === "cancelled" || a.status === "auto_submitted" || (String(a.vivaStatus || "") !== "" && a.status !== "reset");
  });
  const rows = list.map(function (a) {
    const r = regs[a.registrationId] || {};
    const v = String(a.vivaStatus || "") || "pending"; // লিংক বসানোর আগে হওয়া বাতিলও ‘অপেক্ষায়’
    return {
      id: a.id, name: String(a.name), nameEn: String(r.nameEn || ""), className: String(a.className), institution: String(a.institution), phone: normPhone_(a.phone), email: String(r.email || ""),
      status: a.status, statusLabel: STATUS_BN[a.status] || a.status, reason: String(a.cancelReason || a.submitReason || ""), tabs: +a.tab || 0,
      examScore: a.status === "auto_submitted" ? (+a.rawScore || +a.score || 0) : null, total: vivaTotal_(quiz, a),
      viva: v, vivaScore: a.vivaScore === "" || a.vivaScore === undefined ? null : +a.vivaScore, vivaNote: String(a.vivaNote || ""),
      mailedAt: String(a.vivaMailedAt || ""), startedAt: +a.startedAtMs || 0, caseAt: +a.submittedAtMs || 0,
      whatsapp: String(r.whatsapp || ""),
      slotId: String(a.vivaSlot || ""), slotAt: (slotFor_(quiz, a) || {}).at || "", slotLink: (slotFor_(quiz, a) || {}).link || "",
    };
  }).sort(function (x, y) { return (x.viva === "pending" ? 0 : 1) - (y.viva === "pending" ? 0 : 1) || x.caseAt - y.caseAt; });
  const slots = slotsOf_(quiz).map(function (s) {
    return { id: s.id, at: s.at, cap: s.cap, link: s.link || "", used: rows.filter(function (r) { return r.slotId === s.id; }).length };
  });
  return {
    slots: slots,
    quiz: { id: quiz.id, title: quiz.title, vivaLink: quiz.vivaLink, vivaAt: quiz.vivaAt, vivaNote: quiz.vivaNote, marks: quiz.marksPerQuestion, questionCount: quiz.questionCount, resultPublished: quiz.resultPublished },
    rows: rows,
    summary: { total: rows.length, pending: rows.filter(function (r) { return r.viva === "pending"; }).length, done: rows.filter(function (r) { return r.viva === "done"; }).length, absent: rows.filter(function (r) { return r.viva === "absent"; }).length, notMailed: rows.filter(function (r) { return r.viva === "pending" && !r.mailedAt && (!slots.length || r.slotId); }).length, noSlot: slots.length ? rows.filter(function (r) { return !r.slotId; }).length : 0 },
  };
}

function vivaSetup_(b) {
  const sh = getSheet_("Quizzes");
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = findRow_(sh, b.quizId);
  if (row < 0) return { error: "কুইজ পাওয়া যায়নি" };
  const link = String(b.vivaLink || "").trim();
  if (link && !/^https:\/\/[^\s"<>]{6,300}$/.test(link)) return { error: "গুগল মিট লিংক https:// দিয়ে শুরু হতে হবে (যেমনঃ https://meet.google.com/abc-defg-hij)" };
  let at = String(b.vivaAt || "").trim();
  if (at && isNaN(new Date(at).getTime())) return { error: "ভাইভার তারিখ-সময় ঠিক নেই" };
  const note = String(b.vivaNote || "").replace(/\s+/g, " ").trim().slice(0, 300);
  const hs = headers_(sh);
  const old = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
  const set = function (k, v) { const c = sh.getRange(row, hs.indexOf(k) + 1); c.setNumberFormat("@"); c.setValue(v); };
  set("vivaLink", link);
  set("vivaAt", at);
  set("vivaNote", note);
  let slotsChanged = false;
  if (Array.isArray(b.slots)) {
    const clean = [];
    const seen = {};
    for (let i = 0; i < b.slots.length && i < 60; i++) {
      const s = b.slots[i] || {};
      const sat = String(s.at || "").trim();
      const cap = Math.floor(+s.cap);
      const sl = String(s.link || "").trim();
      if (!sat || isNaN(new Date(sat).getTime())) return { error: "স্লট " + (i + 1) + ": তারিখ-সময় ঠিক নেই" };
      if (!(cap >= 1 && cap <= 500)) return { error: "স্লট " + (i + 1) + ": জনসংখ্যা ১ থেকে ৫০০-এর মধ্যে দিন" };
      if (sl && !/^https:\/\/[^\s"<>]{6,300}$/.test(sl)) return { error: "স্লট " + (i + 1) + ": লিংক https:// দিয়ে শুরু হতে হবে" };
      let id = String(s.id || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 12);
      if (!id || seen[id]) id = uuid_().replace(/-/g, "").slice(0, 8);
      seen[id] = 1;
      clean.push({ id: id, at: sat, cap: cap, link: sl });
    }
    set("vivaSlots", JSON.stringify(clean));
    slotsChanged = true;
    // বদলানো/মোছা/ছোট-হওয়া স্লটের শিক্ষার্থীদের বরাদ্দ ও মেইল-চিহ্ন সরানো — তারা নতুন করে বসবে ও নতুন মেইল পাবে
    const ash0 = getSheet_("Attempts");
    ensureHeaders_(ash0, ATTEMPT_HEADERS);
    const data0 = allAttempts_(b.quizId);
    const cSlot = data0.hs.indexOf("vivaSlot") + 1, cMail = data0.hs.indexOf("vivaMailedAt") + 1;
    const oldSlots = Array.isArray(old.vivaSlots) ? old.vivaSlots : pj_(old.vivaSlots, []);
    const byId = {};
    clean.forEach(function (s) { byId[s.id] = s; });
    const oldById = {};
    oldSlots.forEach(function (s) { oldById[s.id] = s; });
    const count = {};
    data0.list.filter(function (a) { return String(a.vivaSlot || "") !== "" && (a.status === "cancelled" || a.status === "auto_submitted"); })
      .sort(function (x, y) { return (+x.submittedAtMs || 0) - (+y.submittedAtMs || 0); })
      .forEach(function (a) {
        const id = String(a.vivaSlot);
        const ns = byId[id];
        if (!ns) { ash0.getRange(a._row, cSlot).setValue(""); ash0.getRange(a._row, cMail).setValue(""); return; }
        count[id] = (count[id] || 0) + 1;
        if (count[id] > ns.cap) { ash0.getRange(a._row, cSlot).setValue(""); ash0.getRange(a._row, cMail).setValue(""); return; }
        const os = oldById[id];
        if (os && (os.at !== ns.at || (os.link || "") !== (ns.link || ""))) ash0.getRange(a._row, cMail).setValue("");
      });
  }
  let marked = 0;
  if (link) {
    // এখনো ভাইভা-ধারায় না ঢোকা বাতিল/অটো-জমা হওয়াদের ‘অপেক্ষায়’ করা
    const ash = getSheet_("Attempts");
    ensureHeaders_(ash, ATTEMPT_HEADERS);
    const data = allAttempts_(b.quizId);
    const col = data.hs.indexOf("vivaStatus") + 1;
    data.list.forEach(function (a) {
      if ((a.status === "cancelled" || a.status === "auto_submitted") && !String(a.vivaStatus || "")) { ash.getRange(a._row, col).setValue("pending"); marked++; }
    });
    if (marked) cacheDrop_(["win_" + b.quizId]);
  }
  const assigned = link ? assignVivaSlots_(b.quizId) : 0;
  return { quizTitle: String(old.title || ""), marked: marked, linkSet: !!link, assigned: assigned, slotsChanged: slotsChanged };
}

/** ভাইভার আমন্ত্রণ-মেইল পাঠানো (একসাথে সর্বোচ্চ ২৫ জন; বাকিটা আবার চাপলে) */
function vivaMail_(b) {
  const quiz = quizById_(b.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  if (!quiz.vivaLink) return { error: "আগে ভাইভার গুগল মিট লিংক সংরক্ষণ করুন" };
  ensureHeaders_(getSheet_("Attempts"), ATTEMPT_HEADERS);
  assignVivaSlots_(b.quizId);
  const want = Array.isArray(b.attemptIds) && b.attemptIds.length ? b.attemptIds.reduce(function (m, id) { m[id] = 1; return m; }, {}) : null;
  const data = allAttempts_(b.quizId);
  const todo = data.list.filter(function (a) {
    if (a.status !== "cancelled" && a.status !== "auto_submitted") return false;
    if (String(a.vivaStatus || "pending") !== "pending") return false;
    if (!slotFor_(quiz, a)) return false; // স্লট বরাদ্দ হয়নি
    return want ? want[a.id] : !a.vivaMailedAt;
  });
  const batch = todo.slice(0, 25);
  let sent = 0, failed = 0;
  const ash = getSheet_("Attempts");
  const mc = data.hs.indexOf("vivaMailedAt") + 1;
  const sc = data.hs.indexOf("vivaStatus") + 1;
  batch.forEach(function (a) {
    if (sendVivaInvite_(a, quiz)) {
      ash.getRange(a._row, mc).setValue(new Date().toISOString());
      if (!String(a.vivaStatus || "")) ash.getRange(a._row, sc).setValue("pending");
      sent++;
    } else failed++;
  });
  return { sent: sent, failed: failed, remaining: Math.max(0, todo.length - batch.length) };
}

function vivaMark_(b) {
  const ctx = loadAttempt_(b.attemptId);
  if (!ctx) return { error: "চেষ্টাটি পাওয়া যায়নি" };
  const a0 = ctx.a;
  if (a0.status !== "cancelled" && a0.status !== "auto_submitted") return { error: "ভাইভা শুধু বাতিল বা অটো-জমা হওয়া পরীক্ষার জন্য" };
  const quiz = quizById_(a0.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  const st = String(b.vivaStatus || "");
  if (["pending", "done", "absent"].indexOf(st) < 0) return { error: "অবস্থা ঠিক নেই" };
  ensureHeaders_(getSheet_("Attempts"), ATTEMPT_HEADERS);
  const ctx2 = loadAttempt_(b.attemptId);
  const a = ctx2.a;
  const total = vivaTotal_(quiz, a);
  const note = String(b.vivaNote || "").replace(/\s+/g, " ").trim().slice(0, 300);
  const before = +a.score || 0;
  if (st === "done") {
    const sc = Math.round((+b.vivaScore) * 100) / 100;
    if (!isFinite(sc) || sc < 0 || sc > total) return { error: "ভাইভার নম্বর ০ থেকে " + total + "-এর মধ্যে দিন" };
    a.vivaScore = sc;
    a.rawScore = sc;
    a.score = Math.round((sc - (+a.penalty || 0)) * 100) / 100;
    if (!(+a.timeMs > 0)) a.timeMs = Math.max(0, (+a.submittedAtMs || Date.now()) - (+a.startedAtMs || Date.now()));
  } else {
    if (String(a.vivaStatus) === "done") { // ভাইভার নম্বর তুলে নিলে আগের (পরীক্ষার) নম্বরে ফেরা
      const orig = scoreAttempt_(a, quiz, questionMap_());
      a.score = orig.score;
    }
    a.vivaScore = "";
    a.rawScore = "";
  }
  a.vivaStatus = st;
  a.vivaNote = note;
  saveAttempt_(ctx2);
  cacheDrop_(["win_" + String(a.quizId)]);
  return { name: String(a.name), status: st, score: +a.score || 0, before: before };
}

/** প্রতি ৫ মিনিটের টাইমারে: বাতিল/অটো-জমা হয়ে যাদের ভাইভার মেইল যায়নি তাদের পাঠানো (লিংক ঠিক করা থাকলে) */
function vivaMailTick_() {
  const quizzes = allQuizzes_().filter(function (q) { return q.vivaLink && q.status === "published"; });
  if (!quizzes.length) return;
  let budget = 15;
  quizzes.forEach(function (q) {
    if (budget <= 0) return;
    assignVivaSlots_(q.id);
    const data = allAttempts_(q.id);
    const need = data.list.filter(function (a) {
      return (a.status === "cancelled" || a.status === "auto_submitted") && String(a.vivaStatus) === "pending" && !a.vivaMailedAt && slotFor_(q, a);
    }).slice(0, budget);
    if (!need.length) return;
    const ash = getSheet_("Attempts");
    const mc = data.hs.indexOf("vivaMailedAt") + 1;
    need.forEach(function (a) {
      budget--;
      if (sendVivaInvite_(a, q) && mc > 0) ash.getRange(a._row, mc).setValue(new Date().toISOString());
    });
  });
}

function overview_() {
  const regs = sheetObjects_(getSheet_("Registrations"));
  const c = { total: regs.length, confirmed: 0, pending: 0, rejected: 0 };
  regs.forEach(function (r) { c[r.status] = (c[r.status] || 0) + 1; });
  return {
    registrations: c,
    activeQuestions: allQuestions_().filter(function (q) { return q.active; }).length,
    mailQuota: totalMailQuota_(),
  };
}


/* =====================================================================
 * অ্যাডমিন: সবাইকে একসাথে ইমেইল
 * ===================================================================== */

function escHtml_(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** সাধারণ লেখা → ইমেইলের HTML: লাইন-ভাঙা, https:// লিংক নিজে নিজে ক্লিকযোগ্য,
 *  আর [লেখা](https://লিংক) লিখলে ওই লেখাটাই লিংক হয়ে যায়। */
function messageToHtml_(text) {
  const esc = escHtml_(text);
  const html = esc.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)/g, function (m, label, url1, url2) {
    if (url1) return '<a href="' + url1 + '" style="color:#d81b60;font-weight:bold">' + label + "</a>";
    let url = url2, tail = "";
    const t = /[.,;:!?)\u0964]+$/.exec(url);
    if (t) { tail = t[0]; url = url.slice(0, -tail.length); }
    return '<a href="' + url + '" style="color:#d81b60;font-weight:bold">' + url + "</a>" + tail;
  });
  return html.replace(/\r?\n/g, "<br>");
}

function bulkRecipients_(audience) {
  const regs = sheetObjects_(getSheet_("Registrations"));
  if (audience === "all") return regs;
  if (["confirmed", "pending", "rejected"].indexOf(audience) >= 0) return regs.filter(function (r) { return r.status === audience; });
  const m = /^(participants|notstarted):(.+)$/.exec(String(audience));
  if (m) {
    const ids = {};
    allAttempts_(m[2]).list.forEach(function (a) { ids[a.registrationId] = 1; });
    return regs.filter(function (r) {
      return m[1] === "participants" ? ids[r.id] : r.status === "confirmed" && !ids[r.id];
    });
  }
  return [];
}

function sendBulkEmail_(b) {
  const subject = String(b.subject || "").trim();
  const message = String(b.message || "").trim();
  if (!subject || !message) return { error: "বিষয় ও বার্তা — দুটোই লিখুন" };
  const site = String(getSettings_().siteUrl || "").replace(/\/$/, "");
  const usesLink = /\{(login|register)\}/.test(message);
  if (usesLink && !site) return { error: "বার্তায় {login}/{register} লিখেছেন, কিন্তু ‘নোটিশ ও সেটিংস’-এ ‘সাইটের লিংক’ দেওয়া নেই — আগে সেটা সংরক্ষণ করুন।" };
  const button = function (label, path, bg) {
    return '<a href="' + site + path + '" style="display:inline-block;background:' + bg + ';color:#ffffff;padding:11px 22px;border-radius:8px;text-decoration:none;font-weight:bold">' + label + "</a>";
  };
  const render = function (name) {
    let html = messageToHtml_(message.replace(/\{name\}/g, name || ""));
    // {login} → লগইন বাটন, {register} → নিবন্ধন বাটন (HTML তৈরির পরে বসানো হয়, তাই নিরাপদ)
    html = html.replace(/\{login\}/g, button("লগইন করুন", "/student/login", "#151a4f")).replace(/\{register\}/g, button("নিবন্ধন করুন", "/register", "#d81b60"));
    return mailLayout_(escHtml_(subject), ["প্রিয় " + escHtml_(name || "অংশগ্রহণকারী") + ",", html], false);
  };
  if (b.testTo) {
    const okSent = sendMailSafe_(String(b.testTo).trim(), "[টেস্ট] " + subject, render("আপনার নাম"));
    return okSent ? { sent: 1, failed: 0, total: 1, nextFrom: null, remaining: totalMailQuota_(), test: true } : { error: "টেস্ট ইমেইল পাঠানো যায়নি — ঠিকানা ঠিক আছে কি দেখুন" };
  }
  const list = bulkRecipients_(b.audience);
  if (!list.length) return { error: "এই তালিকায় কেউ নেই" };
  const res = sendList_(list, b.from, function (r) { return { subject: subject, html: render(r.name) }; });
  cacheDrop_(["relayq"]);
  return res;
}

/* ---- ইমেইল রিলে ব্যবস্থাপনা ---- */
function listRelays_() {
  const relays = loadRelays_();
  return {
    mainEmail: ownerEmail_(),
    mainRemaining: MailApp.getRemainingDailyQuota(),
    relays: relays.map(function (r, i) {
      const q = relayCall_(r, { action: "quota" });
      return { index: i, label: r.label || "রিলে " + (i + 1), host: String(r.url).replace(/^https:\/\/script\.google\.com\/macros\/s\//, "").slice(0, 14) + "…", ok: !!q.ok, remaining: q.ok ? +q.remaining : 0, error: q.ok ? "" : q.message || q.code || "" };
    }),
  };
}

function addRelay_(b) {
  const url = String(b.url || "").trim();
  const secret = String(b.secret || "").trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[^\s]+\/exec$/.test(url)) return "URL সঠিক নয় — ‘https://script.google.com/macros/s/…/exec’ আকারের হতে হবে";
  if (!secret) return "গোপন কোড (সিক্রেট) দিন";
  const list = loadRelays_();
  if (list.length >= 15) return "সর্বোচ্চ ১৫টি রিলে যোগ করা যায়";
  if (list.some(function (r) { return r.url === url; })) return "এই রিলে আগেই যোগ করা আছে";
  const q = relayCall_({ url: url, secret: secret }, { action: "quota" });
  if (!q.ok) return q.code === "AUTH" ? "গোপন কোড (সিক্রেট) মেলেনি — রিলের RELAY_SECRET আর এখানকার কোড একই হতে হবে" : "রিলের সাথে যোগাযোগ হয়নি: " + (q.message || q.code || "");
  list.push({ label: String(b.label || "").trim() || "রিলে " + (list.length + 1), url: url, secret: secret });
  saveRelays_(list);
  return "";
}

function deleteRelay_(index) {
  const list = loadRelays_();
  if (index < 0 || index >= list.length) return "রিলে পাওয়া যায়নি";
  list.splice(index, 1);
  saveRelays_(list);
  return "";
}

function testRelay_(index, to) {
  const r = loadRelays_()[index];
  if (!r) return "রিলে পাওয়া যায়নি";
  const j = relayCall_(r, { action: "send", to: String(to || "").trim(), subject: "[টেস্ট] নববর্ষ কুইজ-২০২৭ — ইমেইল রিলে", html: mailLayout_("রিলে ঠিকমতো কাজ করছে ✓", ["এই ইমেইলটি অতিরিক্ত Google অ্যাকাউন্ট (রিলে) থেকে এসেছে।"], false), name: MAIL_NAME, replyTo: ownerEmail_() });
  return j.ok ? "" : j.message || j.code || "পাঠানো যায়নি";
}

/* =====================================================================
 * HTTP এন্ট্রি পয়েন্ট
 * ===================================================================== */

function res_(r) {
  if (r && r.error) return fail_(r.error, r.code);
  return ok_(r);
}

function doGet(e) {
  try {
    if (e.parameter.action === "getSettings") return ok_(publicSettings_());
    return fail_("অজানা action");
  } catch (err) {
    return fail_(String(err));
  }
}

function doPost(e) {
  let b;
  try {
    b = JSON.parse(e.postData.contents);
  } catch (err) {
    return fail_("ভুল রিকোয়েস্ট ফরম্যাট");
  }
  const action = b.action;

  try {
    /* ---------- অ্যাডমিন (adminLogin বাদে সবকিছুর আগে টোকেন যাচাই) ---------- */
    let adminName = "";
    if (String(action).indexOf("admin") === 0 && action !== "adminLogin") {
      adminName = checkAdmin_(b.token);
      if (!adminName) return fail_("Unauthorized", "AUTH");
    }
    const A = function (act, detail) { audit_(adminName, act, detail); };

    /* ---------- শিক্ষার্থী (যাচাইসহ) ---------- */
    const studentActions = ["studentMe", "updateProfile", "quizInfo", "startQuiz", "syncQuiz", "submitQuiz", "studentCertificate", "feedbackForm", "submitFeedback"];
    let reg = null;
    if (studentActions.indexOf(action) >= 0) {
      reg = studentAuth_(b.token, action === "startQuiz");
      if (!reg) return fail_("লগইনের মেয়াদ শেষ — আবার লগইন করুন।", "AUTH");
    }

    switch (action) {
      /* ---- পাবলিক ---- */
      case "register": {
        if (b.hp) return ok_({}); // হানিপট ঘর ভরা — বট; চুপচাপ সফল দেখিয়ে বাদ দেওয়া
        if (typeof b.t !== "number" || b.t < 4000) return fail_("ফর্ম খুব দ্রুত জমা হয়েছে — পেইজ রিফ্রেশ করে ভালোভাবে পূরণ করে আবার চেষ্টা করুন।");
        const err = registerStudent_(b);
        return err ? fail_(err) : ok_({});
      }
      case "checkStatus": {
        const r = findRegByContact_(b.phone, b.email);
        if (!r) return fail_("কোনো নিবন্ধন পাওয়া যায়নি। মোবাইল নম্বর ও ইমেইল দুটোই সঠিকভাবে দিন।");
        return ok_({ name: r.name, nameEn: String(r.nameEn || ""), className: r.className, institution: r.institution, division: r.division, status: r.status, note: r.note });
      }
      case "submitContact": {
        if (!b.email || !b.message) return fail_("ইমেইল ও মেসেজ দিন");
        appendByHeaders_(getSheet_("Contacts"), { id: uuid_(), email: b.email, phone: b.phone || "", message: String(b.message).slice(0, 2000), status: "new", createdAt: new Date().toISOString() });
        return ok_({});
      }

      /* ---- শিক্ষার্থী ---- */
      case "requestPasswordReset": return res_(requestPasswordReset_(b.email));
      case "confirmPasswordReset": return res_(confirmPasswordReset_(b.email, b.code, b.newPassword));
      case "studentLogin": {
        const key = String(b.email || "").trim().toLowerCase();
        if (isLocked_("stu", key)) return fail_("অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে — ১৫ মিনিট পরে আবার চেষ্টা করুন, অথবা ‘পাসওয়ার্ড ভুলে গেছেন?’ ব্যবহার করুন।");
        const token = studentLogin_(b.email, b.password);
        if (!token) { noteFail_("stu", key); return fail_("ভুল ইমেইল বা পাসওয়ার্ড।"); }
        clearFails_("stu", key);
        return ok_({ token: token });
      }
      case "studentMe": return ok_(studentMe_(reg));
      case "updateProfile": return res_(updateProfile_(reg, b.token, b));
      case "quizInfo": return res_(quizInfo_(reg, b.quizId));
      case "feedbackForm": return res_(feedbackForm_(reg, b.quizId));
      case "submitFeedback": return res_(submitFeedback_(reg, b));
      case "startQuiz": return res_(startQuiz_(reg, b.quizId, { fp: b.fp, ip: b.ip }));
      case "studentCertificate": return res_(studentCertificate_(reg, b.quizId, b.kind));
      case "verifyCertificate": return res_(verifyCertificate_(b.code));
      case "syncQuiz": return res_(syncQuiz_(reg, b, false));
      case "submitQuiz": return res_(syncQuiz_(reg, b, true));

      /* ---- অ্যাডমিন ---- */
      case "adminLogin": {
        const key = String(b.username || "").trim().toLowerCase();
        if (isLocked_("adm", key, 5) || isLocked_("admg", "all", 30)) return fail_("অনেকবার ভুল চেষ্টা হয়েছে — ১৫ মিনিট পরে আবার চেষ্টা করুন।");
        const token = adminLogin_(b.username, b.password);
        if (!token) { noteFail_("adm", key); noteFail_("admg", "all"); audit_(key || "?", "লগইন ব্যর্থ", ""); return fail_("ভুল ইউজারনেম বা পাসওয়ার্ড।"); }
        clearFails_("adm", key);
        audit_(key, "লগইন", "");
        return ok_({ token: token });
      }
      case "adminChangePassword": {
        const err = adminChangePassword_(b.token, b.oldPassword, b.newPassword);
        return err ? fail_(err) : ok_({});
      }
      case "adminListAdmins": return ok_(listAdmins_(b.token));
      case "adminAddAdmin": { const e = addAdmin_(b.username, b.password); if (!e) A("অ্যাডমিন যোগ", b.username); return e ? fail_(e) : ok_({}); }
      case "adminDeleteAdmin": { const e = deleteAdmin_(b.token, b.username); if (!e) A("অ্যাডমিন মোছা", b.username); return e ? fail_(e) : ok_({}); }
      case "adminOverview": return ok_(overview_());

      case "adminListRegistrations": {
        const rows = sheetObjects_(getSheet_("Registrations"));
        const cnt = {};
        const norm = function (v) { return String(v || "").trim().toUpperCase(); };
        rows.forEach(function (r) { const k = norm(r.transactionId); if (k) cnt[k] = (cnt[k] || 0) + 1; });
        return ok_(rows.map(function (r) {
          const o = regFromRow_(r);
          o.bkashSender = normPhone_(r.bkashSender);
          o.transactionId = String(r.transactionId || "");
          o.createdAt = toIso_(r.createdAt);
          o.duplicateTrx = !!norm(r.transactionId) && cnt[norm(r.transactionId)] > 1;
          delete o._row;
          return o;
        }));
      }
      case "adminUpdateRegistrationStatus": {
        const sh = getSheet_("Registrations");
        const hs = headers_(sh);
        const row = findRow_(sh, b.id);
        if (row < 0) return fail_("নিবন্ধন পাওয়া যায়নি");
        const old = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
        if (["pending", "confirmed", "rejected"].indexOf(b.status) < 0) return fail_("ভুল স্ট্যাটাস");
        sh.getRange(row, hs.indexOf("status") + 1).setValue(b.status);
        sh.getRange(row, hs.indexOf("note") + 1).setValue(b.status === "rejected" ? String(b.note || "") : "");
        if (old.studentToken) cacheDrop_(["st_" + old.studentToken]);
        if (b.status === "confirmed" && old.status !== "confirmed") notifyConfirmed_(old);
        A("নিবন্ধন স্ট্যাটাস", old.name + " → " + b.status);
        return ok_({});
      }
      case "adminUpdateSettings": setSettings_(b); A("সেটিংস বদল", Object.keys(b).filter(function (k) { return ["action", "token"].indexOf(k) < 0; }).join(", ")); return ok_({});
      case "adminAddNotice":
        appendByHeaders_(getSheet_("Notices"), { id: uuid_(), message: String(b.message || "").slice(0, 500), active: "TRUE", createdAt: new Date().toISOString() });
        return ok_({});
      case "adminListNotices":
        return ok_(sheetObjects_(getSheet_("Notices")).filter(function (n) { return isTrue_(n.active); }).map(function (n) { return { id: n.id, message: n.message }; }));
      case "adminDeleteNotice": {
        const sh = getSheet_("Notices");
        const row = findRow_(sh, b.id);
        if (row > 0) sh.deleteRow(row);
        return ok_({});
      }
      case "adminListContacts":
        return ok_(sheetObjects_(getSheet_("Contacts")).map(function (c) { return { id: c.id, email: c.email, phone: normPhone_(c.phone), message: c.message, status: c.status, createdAt: toIso_(c.createdAt) }; }));
      case "adminMarkContactDone": {
        const sh = getSheet_("Contacts");
        const row = findRow_(sh, b.id);
        if (row > 0) sh.getRange(row, CONTACT_HEADERS.indexOf("status") + 1).setValue(b.status);
        return ok_({});
      }

      /* ---- প্রশ্ন ব্যাংক ---- */
      case "adminListQuestions": return ok_(allQuestions_());
      case "adminSaveQuestion": return res_(saveQuestion_(b));
      case "adminDeleteQuestion": {
        const sh = getSheet_("Questions");
        const row = findRow_(sh, b.id);
        if (row > 0) sh.deleteRow(row);
        return ok_({});
      }
      case "adminToggleQuestion": {
        const sh = getSheet_("Questions");
        const row = findRow_(sh, b.id);
        if (row > 0) sh.getRange(row, QUESTION_HEADERS.indexOf("active") + 1).setValue(b.active ? "TRUE" : "FALSE");
        return ok_({});
      }
      case "adminImportQuestions": {
        let added = 0;
        (b.items || []).slice(0, 500).forEach(function (q) {
          if (!validateQuestion_(q)) { saveQuestion_({ text: q.text, options: q.options, correct: q.correct, active: true, fixedOrder: false }); added++; }
        });
        return ok_({ added: added });
      }

      /* ---- কুইজ ---- */
      case "adminListQuizzes": {
        const list = allQuizzes_().sort(function (x, y) { return new Date(y.startAt) - new Date(x.startAt); });
        return ok_({ quizzes: list, activeQuestions: allQuestions_().filter(function (q) { return q.active; }).length });
      }
      case "adminSaveQuiz": {
        const r = saveQuiz_(b);
        if (r.error) return fail_(r.error);
        let mail = null;
        if (b.sendEmail && b.status === "published") mail = sendQuizEmails_(quizById_(r.id));
        A("কুইজ সংরক্ষণ", b.title + " (" + b.status + ")");
        return ok_({ id: r.id, mail: mail });
      }
      case "adminDeleteQuiz": {
        const sh = getSheet_("Quizzes");
        const row = findRow_(sh, b.id);
        if (row > 0) sh.deleteRow(row);
        const at = getSheet_("Attempts");
        const hs = headers_(at);
        const col = hs.indexOf("quizId") + 1;
        const last = at.getLastRow();
        if (last >= 2) {
          const vals = at.getRange(2, col, last - 1, 1).getValues();
          for (let i = vals.length - 1; i >= 0; i--) if (String(vals[i][0]) === String(b.id)) at.deleteRow(i + 2);
        }
        cacheDrop_(["public_v1"]);
        A("কুইজ মোছা", b.id);
        return ok_({});
      }
      case "adminSendQuizEmails": {
        const q = quizById_(b.id);
        if (!q) return fail_("কুইজ পাওয়া যায়নি");
        return ok_(sendQuizEmails_(q, b.from));
      }

      /* ---- মনিটর ও ফলাফল ---- */
      case "adminMonitor": return res_(monitor_(b.quizId));
      case "adminAttemptDetail": return res_(attemptDetail_(b.attemptId));
      case "adminCancelAttempt": {
        ensureHeaders_(getSheet_("Attempts"), ATTEMPT_HEADERS);
        const ctx = loadAttempt_(b.attemptId);
        if (!ctx) return fail_("চেষ্টাটি পাওয়া যায়নি");
        if (ctx.a.status !== "in_progress") return fail_("এই পরীক্ষা এখন আর চলছে না — শুধু চলমান পরীক্ষা বাতিল করা যায়।");
        const quiz = quizById_(ctx.a.quizId);
        ctx.a.status = "cancelled";
        ctx.a.cancelReason = String(b.reason || "");
        ctx.a.submittedAtMs = Date.now();
        if (quiz && quiz.vivaLink) ctx.a.vivaStatus = "pending";
        saveAttempt_(ctx);
        if (quiz && quiz.vivaLink) {
          assignVivaSlots_(quiz.id);
          const fresh = loadAttempt_(b.attemptId); // বরাদ্দ-করা স্লটসহ
          if (fresh && sendVivaInvite_(fresh.a, quiz)) { fresh.a.vivaMailedAt = new Date().toISOString(); saveAttempt_(fresh); }
        } else notifyCancelled_(ctx.a.registrationId, quiz ? quiz.title : "");
        A("পরীক্ষা বাতিল", ctx.a.name + " — " + String(b.reason || ""));
        return ok_({});
      }
      case "adminResetAttempt": {
        ensureHeaders_(getSheet_("Attempts"), ATTEMPT_HEADERS);
        const ctx = loadAttempt_(b.attemptId);
        if (!ctx) return fail_("চেষ্টাটি পাওয়া যায়নি");
        const prev = ctx.a.status;
        const lateMin = Math.max(0, Math.min(1440, Math.floor(+b.lateMin || 0)));
        ctx.a.status = "reset";
        ctx.a.resetPassUntil = lateMin > 0 ? Date.now() + lateMin * 60000 : "";
        ctx.a.vivaStatus = "";
        ctx.a.vivaSlot = "";
        saveAttempt_(ctx);
        cacheDrop_(["win_" + String(ctx.a.quizId), "st_" + String(ctx.a.registrationId)]);
        A("পরীক্ষা রিসেট", ctx.a.name + " (আগের অবস্থা: " + (STATUS_BN[prev] || prev) + (lateMin ? ", দেরিতে ঢোকার সুযোগ " + lateMin + " মিনিট" : "") + ")");
        return ok_({});
      }
      case "adminListRelays": return ok_(listRelays_());
      case "adminAddRelay": { const e = addRelay_(b); return e ? fail_(e) : ok_({}); }
      case "adminDeleteRelay": { const e = deleteRelay_(+b.index); return e ? fail_(e) : ok_({}); }
      case "adminTestRelay": { const e = testRelay_(+b.index, b.to); return e ? fail_(e) : ok_({}); }
      case "adminSendBulkEmail": { const r = sendBulkEmail_(b); if (!r.error && !r.test) A("বাল্ক ইমেইল", b.audience + " — " + String(b.subject).slice(0, 60) + " (" + r.sent + " জন)"); return res_(r); }
      case "adminAuditLog": return ok_(auditList_());
      case "adminListSignatories": return ok_(listSignatories_());
      case "adminSaveSignatory": { const r = saveSignatory_(b); if (!r.error) A("স্বাক্ষরকারী সংরক্ষণ", b.name); return res_(r); }
      case "adminDeleteSignatory": { const e = deleteSignatory_(b.id); if (!e) A("স্বাক্ষরকারী মোছা", b.id); return e ? fail_(e) : ok_({}); }
      case "adminGetCertText": return ok_(getCertText_(b.lang));
      case "adminSaveCertText": { const r = saveCertText_(b.texts, b.lang); A("সনদের লেখা বদল", Object.keys(r).join(", ") || "ডিফল্টে ফেরত"); return ok_(r); }
      case "adminSaveCertConfig": {
        const e = saveCertConfig_(b);
        if (e) return fail_(e);
        A("সনদ কনফিগ", (b.certPublished ? "প্রকাশিত" : "অপ্রকাশিত") + ", বিজয়ী " + b.certWinners + (b.certAuto ? ", অটো" : ""));
        return ok_({});
      }
      case "adminPublishResult": { const r = publishResult_(b); if (!r.error) A(r.published ? "ফলাফল প্রকাশ" : "ফলাফল অপ্রকাশ", String(b.quizId) + (r.mail ? " — ইমেইল " + r.mail.sent + " জন" : "")); return res_(r); }
      case "adminSendResultEmails": { const q = quizById_(b.quizId); if (!q) return fail_("কুইজ পাওয়া যায়নি"); if (!q.resultPublished) return fail_("আগে ফলাফল ‘প্রকাশ’ করুন"); const r = sendResultEmails_(q, b.from); A("ফলাফলের ইমেইল", q.title + " (" + r.sent + " জন)"); return ok_(r); }
      case "adminSendCertEmails": {
        const q = quizById_(b.quizId);
        if (!q) return fail_("কুইজ পাওয়া যায়নি");
        if (!q.certPublished) return fail_("আগে সনদ ‘প্রকাশিত’ করে সংরক্ষণ করুন, তারপর ইমেইল পাঠান।");
        const r = sendCertEmails_(q, b.from);
        A("সনদের ইমেইল", q.title + " (" + r.sent + " জন)");
        return ok_(r);
      }
      case "adminCertificateBatch": return res_(adminCertificateBatch_(b));
      case "adminAnnounce": { const e = announce_(b.quizId, b.message); if (!e) A("লাইভ ঘোষণা", String(b.message).slice(0, 80)); return e ? fail_(e) : ok_({}); }
      case "adminExtendTime": { const r = extendTime_(b); if (!r.error) A("সময় বাড়ানো", "+" + b.minutes + " মিনিট — " + (b.attemptId ? "একজন" : r.count + " জন")); return res_(r); }
      case "adminBackupNow": { const r = backupNow_(); A("ব্যাকআপ", r.name); return ok_(r); }
      case "adminQuizResults": return res_(quizResults_(b.quizId));
      case "adminRiskReview": return res_(riskReview_(b.quizId));
      case "adminVivaList": return res_(vivaList_(b.quizId));
      case "adminPublishCheck": return res_(publishCheck_(b.quizId));
      case "adminQuestionStats": return res_(questionStats_(b.quizId));
      case "adminFeedbackGet": return res_(feedbackAdminGet_(b.quizId));
      case "adminFeedbackSave": { const r = feedbackSave_(b); if (!r.error) A("মতামত-ফর্ম", String(b.quizId).slice(0, 8) + " — " + r.count + "টি প্রশ্ন, " + (r.open ? "চালু" : "বন্ধ")); return res_(r); }
      case "adminFeedbackResults": return res_(feedbackResults_(b.quizId));
      case "adminVivaAssign": { const r = vivaAssign_(b); if (!r.error) A("ভাইভার স্লট বদল", r.name + (r.slotId ? "" : " — বরাদ্দ তোলা হয়েছে")); return res_(r); }
      case "adminVivaSetup": { const r = vivaSetup_(b); if (!r.error) A("ভাইভা সেটআপ", r.quizTitle + (r.linkSet ? " — লিংক সংরক্ষিত" : " — লিংক মোছা") + (r.marked ? " (" + r.marked + " জন ভাইভা-ধারায়)" : "")); return res_(r); }
      case "adminVivaMail": { const r = vivaMail_(b); if (!r.error) A("ভাইভার মেইল", r.sent + " জন" + (r.failed ? " (ব্যর্থ " + r.failed + ")" : "")); return res_(r); }
      case "adminVivaMark": { const r = vivaMark_(b); if (!r.error) A("ভাইভা নম্বর", r.name + " — " + (r.status === "done" ? "নম্বর " + r.score : r.status === "absent" ? "অনুপস্থিত" : "অপেক্ষায়")); return res_(r); }
      case "adminReviewDetail": return res_(reviewDetail_(b.attemptId));
      case "adminSetPenalty": { const r = setPenalty_(b); if (!r.error) A(r.penalty > 0 ? "নম্বর কর্তন" : "নম্বর কর্তন ফেরত", r.name + " — " + r.before + " → " + r.score + (b.note ? " (" + String(b.note).slice(0, 80) + ")" : "")); return res_(r); }
      case "adminReviewMark": { const r = setReviewMark_(b); if (!r.error) A("রিভিউ চিহ্ন", r.name + " — " + (r.status === "cleared" ? "ঠিক আছে" : r.status === "flagged" ? "সন্দেহজনক" : "চিহ্ন মোছা")); return res_(r); }

      default:
        return fail_("অজানা action");
    }
  } catch (err) {
    return fail_("সার্ভারে ত্রুটি: " + String(err));
  }
}
