// নামের ঘরের নিয়ম — ব্যাকএন্ডের (Code.gs) BN_NAME_RE / EN_NAME_RE-এর হুবহু মিল।
// ফ্রন্টএন্ডে ভুল অক্ষর ঢুকতেই দেয় না; ব্যাকএন্ড আবার যাচাই করে (কেউ সরাসরি API ডাকলেও আটকায়)।

export const DIVISIONS = ["ঢাকা", "চট্টগ্রাম", "রাজশাহী", "খুলনা", "বরিশাল", "সিলেট", "রংপুর", "ময়মনসিংহ", "কুমিল্লা"];

// সকল শ্রেণি: প্রথম–দ্বাদশ ছাড়াও উচ্চশিক্ষা ও অন্যান্য
export const CLASSES = ["প্রথম", "দ্বিতীয়", "তৃতীয়", "চতুর্থ", "পঞ্চম", "ষষ্ঠ", "সপ্তম", "অষ্টম", "নবম", "দশম", "একাদশ", "দ্বাদশ", "স্নাতক (অনার্স/ডিগ্রি)", "স্নাতকোত্তর", "অন্যান্য"];

const BN_FIRST = "\\u0985-\\u09B9\\u09CE\\u09DC-\\u09DF\\u09E0-\\u09E1"; // নামের প্রথম অক্ষর: বাংলা স্বর/ব্যঞ্জন
const BN_BODY = "\\u0981-\\u09E3\\u200C\\u200D .\\-"; // বাকি অংশ: বাংলা অক্ষর, কার-চিহ্ন, হসন্ত, ZWJ/ZWNJ, স্পেস, ডট, হাইফেন (বাংলা সংখ্যা নয়)

const BN_NOT_ALLOWED = new RegExp(`[^${BN_BODY}]`, "g");
const BN_LEADING_JUNK = new RegExp(`^[^${BN_FIRST}]+`);
const BN_VALID = new RegExp(`^[${BN_FIRST}][${BN_BODY}]*$`);

/** বাংলা নামের ঘর: বাংলা ছাড়া সব অক্ষর (ইংরেজি, সংখ্যা, চিহ্ন) সাথে সাথে বাদ */
export const cleanBnName = (v) => String(v || "").replace(BN_NOT_ALLOWED, "").replace(BN_LEADING_JUNK, "").replace(/ {2,}/g, " ").slice(0, 80);
export const validBnName = (v) => {
  const s = String(v || "").trim();
  return s.length >= 2 && BN_VALID.test(s);
};

/** ইংরেজি নামের ঘর: শুধু ইংরেজি অক্ষর, স্পেস, ডট, হাইফেন, অ্যাপোস্ট্রফি */
export const cleanEnName = (v) => String(v || "").replace(/[^A-Za-z .'\-]/g, "").replace(/^[^A-Za-z]+/, "").replace(/ {2,}/g, " ").slice(0, 80);
export const validEnName = (v) => /^[A-Za-z][A-Za-z .'\-]{1,79}$/.test(String(v || "").trim());

export const BN_NAME_ERROR = "‘শিক্ষার্থীর নাম (বাংলায়)’ ঘরে শুধু বাংলা অক্ষরে নাম লিখুন — ইংরেজি অক্ষর, সংখ্যা বা অন্য চিহ্ন চলবে না।";
export const EN_NAME_ERROR = "‘Student’s Name (in English)’ ঘরে ইংরেজি অক্ষরে নাম লিখুন (শুধু ইংরেজি অক্ষর, স্পেস, ডট ও হাইফেন)।";

/** প্রতিষ্ঠানের ইংরেজি নাম: ইংরেজি অক্ষর, সংখ্যা, স্পেস ও . , ' & ( ) / - */
export const cleanInstEn = (v) => String(v || "").replace(/[^A-Za-z0-9 .,'&()/\-]/g, "").replace(/^[^A-Za-z0-9]+/, "").replace(/ {2,}/g, " ").slice(0, 120);
export const validInstEn = (v) => /^[A-Za-z0-9][A-Za-z0-9 .,'&()/\-]{1,119}$/.test(String(v || "").trim());
export const INST_EN_ERROR = "‘Institution Name (in English)’ ঘরে প্রতিষ্ঠানের নাম ইংরেজিতে লিখুন (ইংরেজি অক্ষর, সংখ্যা, স্পেস ও . , & ( ) - / চলবে)।";
