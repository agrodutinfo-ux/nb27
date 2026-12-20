// নববর্ষ ২০২৭ থিমে সনদপত্র (সার্টিফিকেট) আঁকার কোড — শুধু ক্যানভাস 2D API ব্যবহার করা হয়েছে।
// এটা ব্রাউজারে (প্রিভিউ/PDF) এবং Node-এ (টেস্ট) একইভাবে চলে। আকার: A4 ল্যান্ডস্কেপ, ১৭৫৪×১২৪০ একক (১৫০ dpi)।

import qrcode from "qrcode-generator";

export const CERT_W = 1754;
export const CERT_H = 1240;

const NAVY = "#151a4f";
const NAVY_DARK = "#090c2c";
const MAGENTA = "#d81b60";
const GOLD = "#f4b52e";
const GOLD_DARK = "#b9810f";
const TEAL = "#18a999";
const PAPER = "#fdf8ee";
const INK = "#1c2040";

// সনদের সব লেখা Tiro Bangla-য় (তীক্ষ্ণ, হালকা ওজনের — গোল-গোল/মোটা নয়)। public/fonts/Nikosh.ttf দিলে সেটাই সবার আগে ব্যবহার হয়।
export const SERIF = '"NQNikosh", "NQTiro", "Tiro Bangla", serif';
export const SANS = SERIF; // সব লেখাতেই Tiro Bangla

/** সনদের ডিফল্ট লেখা — অ্যাডমিন প্যানেল থেকে বদলানো যায়। {quiz} {rank} {name} {nameEn} {class} {institution} বসানো যায়; **মোটা** লেখা দুই তারা দিয়ে */
export const DEFAULT_TEXTS = {
  orgName: "অগ্রদূত",
  titleParticipation: "অংশগ্রহণ সনদ",
  titleWinner: "সম্মাননা সনদ",
  ribbon: "{quiz}  ·  শুভ নববর্ষ ২০২৭",
  lead: "এই মর্মে প্রত্যয়ন করা যাচ্ছে যে",
  bodyParticipation: "নতুন বছর ২০২৭ উপলক্ষে অগ্রদূত আয়োজিত “{quiz}” অনলাইন লাইভ কুইজে **সফলভাবে অংশগ্রহণ** করেছে। তার এই আগ্রহ ও উদ্যমের জন্য আমরা আন্তরিক অভিনন্দন ও শুভ নববর্ষের শুভকামনা জানাই।",
  bodyWinner: "নতুন বছর ২০২৭ উপলক্ষে অগ্রদূত আয়োজিত “{quiz}” অনলাইন লাইভ কুইজে অসাধারণ দক্ষতায় **{rank} স্থান** অর্জন করে বিজয়ীর গৌরব লাভ করেছে। তার এই কৃতিত্বের জন্য আমরা আন্তরিক অভিনন্দন ও শুভ নববর্ষের শুভকামনা জানাই।",
};

/** ইংরেজি সনদের ডিফল্ট লেখা (অ্যাডমিন ‘সনদের লেখা’ থেকে ইংরেজিতে বদলানো যায়) */
export const DEFAULT_TEXTS_EN = {
  orgName: "Agrodut",
  titleParticipation: "Certificate of Participation",
  titleWinner: "Certificate of Achievement",
  ribbon: "{quiz}  ·  Happy New Year 2027",
  lead: "This is to certify that",
  bodyParticipation: "has successfully **participated** in the online live quiz “{quiz}”, organised by Agrodut to welcome the New Year 2027. We warmly congratulate the participant on the enthusiasm and effort, and wish a very happy New Year.",
  bodyWinner: "has secured the **{rank} position** in the online live quiz “{quiz}”, organised by Agrodut to welcome the New Year 2027, with outstanding performance. We heartily congratulate the winner and wish a very happy New Year.",
};

const CLASS_EN = { প্রথম: "Class One", দ্বিতীয়: "Class Two", তৃতীয়: "Class Three", চতুর্থ: "Class Four", পঞ্চম: "Class Five", ষষ্ঠ: "Class Six", সপ্তম: "Class Seven", অষ্টম: "Class Eight", নবম: "Class Nine", দশম: "Class Ten", একাদশ: "Class Eleven", দ্বাদশ: "Class Twelve", "স্নাতক (অনার্স/ডিগ্রি)": "Undergraduate (Honours/Degree)", স্নাতকোত্তর: "Postgraduate", অন্যান্য: "" };
/** ইংরেজি সনদে শ্রেণি; ‘অন্যান্য’ হলে ফাঁকা (শুধু প্রতিষ্ঠান ছাপা হয়) */
export const classLabelEn = (c) => (Object.prototype.hasOwnProperty.call(CLASS_EN, c) ? CLASS_EN[c] : String(c || ""));
export const ordinalEn = (n) => {
  const v = +n;
  const s = ["th", "st", "nd", "rd"];
  const m = v % 100;
  return `${v}${s[(m - 20) % 10] || s[m] || s[0]}`;
};

function fillText(tpl, data) {
  return String(tpl)
    .replace(/\{quiz\}/g, data.quizTitle || "")
    .replace(/\{rank\}/g, data.rank ? (data.lang === "en" ? ordinalEn(data.rank) : rankWord(data.rank)) : "")
    .replace(/\{nameEn\}/g, data.nameEn || "")
    .replace(/\{name\}/g, data.name || "")
    .replace(/\{class\}/g, data.className || "")
    .replace(/\{institution\}/g, data.institution || "");
}

/** "আগে **মোটা** পরে" → [{t},{t,bold}] */
function templateParts(str, boldColor) {
  return str.split("**").map((t, i) => (i % 2 ? { t, bold: true, color: boldColor } : { t })).filter((p) => p.t);
}

const BN = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
/** স্কুলের শ্রেণি হলে "দশম শ্রেণি", নইলে (স্নাতক/অন্যান্য) যেমন আছে তেমনই */
const classLabel = (c) =>
  /^(প্রথম|দ্বিতীয়|তৃতীয়|চতুর্থ|পঞ্চম|ষষ্ঠ|সপ্তম|অষ্টম|নবম|দশম|একাদশ|দ্বাদশ)$/.test(String(c || "")) ? `${c} শ্রেণি` : String(c || "");

export const bnDigits = (v) => String(v).replace(/[0-9]/g, (d) => BN[+d]);

const RANK_WORDS = ["", "প্রথম", "দ্বিতীয়", "তৃতীয়", "চতুর্থ", "পঞ্চম", "ষষ্ঠ", "সপ্তম", "অষ্টম", "নবম", "দশম"];
export const rankWord = (r) => RANK_WORDS[r] || `${bnDigits(r)}তম`;

/** ইংরেজি নামের বানান: সব ছোট বা সব বড় হাতের হলে প্রতিটি শব্দের প্রথম অক্ষর বড় করে; নইলে যেমন লেখা তেমনই */
export function prettyEnglishName(s) {
  const v = String(s || "").replace(/\s+/g, " ").trim();
  if (!v) return "";
  if (v !== v.toLowerCase() && v !== v.toUpperCase()) return v;
  return v.toLowerCase().replace(/(^|[\s.'\-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
}

/* ---------------- ছোট ছোট আঁকার সহায়ক ---------------- */

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function star(ctx, x, y, r1, r2, n, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? r1 : r2;
    const a = rot + (i * Math.PI) / n;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** নানা ছাঁচের পাপড়ি/পাতা: (cx,cy) থেকে angle দিকে len লম্বা, wid চওড়া */
function leaf(ctx, cx, cy, angle, len, wid) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
  ctx.closePath();
  ctx.restore();
}

function withLeaf(ctx, cx, cy, angle, len, wid, fill, stroke, lw) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw || 2;
    ctx.stroke();
  }
  ctx.restore();
}


/** QR কোড: সাদা জমিনে নেভি ঘর, সোনালি কিনারা। স্ক্যান করলে text (যাচাইয়ের লিংক) খোলে */
function drawQr(ctx, text, cx, cy, size) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 2;
  const cell = size / (n + quiet * 2);
  const x0 = cx - size / 2;
  const y0 = cy - size / 2;
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = metal(ctx, x0, y0, x0 + size, y0 + size);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x0 - 8, y0 - 8, size + 16, size + 16, 12) : ctx.rect(x0 - 8, y0 - 8, size + 16, size + 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = NAVY;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(x0 + (c + quiet) * cell, y0 + (r + quiet) * cell, Math.ceil(cell), Math.ceil(cell));
  ctx.restore();
}

/** চার-কোনা ঝিলিক-তারা */
function sparkle(ctx, x, y, s, fill) {
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.quadraticCurveTo(x + s * 0.12, y - s * 0.12, x + s, y);
  ctx.quadraticCurveTo(x + s * 0.12, y + s * 0.12, x, y + s);
  ctx.quadraticCurveTo(x - s * 0.12, y + s * 0.12, x - s, y);
  ctx.quadraticCurveTo(x - s * 0.12, y - s * 0.12, x, y - s);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** আতশবাজির বিস্ফোরণ: কেন্দ্র থেকে ছড়ানো রশ্মি, মাথায় বিন্দু, মাঝখানে উজ্জ্বল কেন্দ্র */
function fireBurst(ctx, x, y, r, color, dotColor, n = 14, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const long = i % 2 === 0;
    const r0 = r * 0.3;
    const r1 = r * (long ? 1 : 0.72);
    ctx.strokeStyle = color;
    ctx.lineWidth = long ? 4.5 : 3;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
    ctx.stroke();
    circle(ctx, x + Math.cos(a) * r * (long ? 1.2 : 0.9), y + Math.sin(a) * r * (long ? 1.2 : 0.9), long ? 5 : 3.4);
    ctx.fillStyle = dotColor;
    ctx.fill();
  }
  circle(ctx, x, y, r * 0.1);
  ctx.fillStyle = "#fff6d6";
  ctx.fill();
  ctx.restore();
}

/** শহরের স্কাইলাইনের ছায়া (সনদের নিচের দিকে, ফিকে) */
function skyline(ctx, x0, x1, baseY, fill) {
  const rnd = seeded(77);
  ctx.fillStyle = fill;
  let x = x0;
  while (x < x1) {
    const w = 34 + rnd() * 52;
    const h = 40 + rnd() * 120;
    ctx.fillRect(x, baseY - h, Math.min(w, x1 - x), h);
    x += w + 2;
  }
}

/** ধাতব সোনালি গ্রেডিয়েন্ট */
function metal(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, "#fbe08a");
  g.addColorStop(0.28, "#e9a820");
  g.addColorStop(0.55, "#b9810f");
  g.addColorStop(0.78, "#f3cf6b");
  g.addColorStop(1, "#c8921a");
  return g;
}

/** গোল সিল (র‍্যাঙ্ক/অংশগ্রহণ): রশ্মি, ঢেউখেলানো ধাতব ধার, ভেতরে লেখা */
function seal(ctx, x, y, r, main, label, sub, stars) {
  // ফিতা
  [-1, 1].forEach((d) => {
    ctx.beginPath();
    ctx.moveTo(x + d * r * 0.25, y + r * 0.6);
    ctx.lineTo(x + d * r * 0.88, y + r * 1.8);
    ctx.lineTo(x + d * r * 0.48, y + r * 1.6);
    ctx.lineTo(x + d * r * 0.22, y + r * 1.88);
    ctx.lineTo(x, y + r * 0.9);
    ctx.closePath();
    ctx.fillStyle = main;
    ctx.fill();
    ctx.strokeStyle = metal(ctx, x - r, y, x + r, y + r * 2);
    ctx.lineWidth = 3.5;
    ctx.stroke();
  });
  // রশ্মি
  ctx.fillStyle = "rgba(233,168,32,0.30)";
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r * 1.28, a0, a0 + Math.PI / 24);
    ctx.closePath();
    ctx.fill();
  }
  // ঢেউখেলানো ধার
  const n = 30;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    circle(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.09);
    ctx.fillStyle = metal(ctx, x - r, y - r, x + r, y + r);
    ctx.fill();
  }
  circle(ctx, x, y, r);
  ctx.fillStyle = metal(ctx, x - r, y - r, x + r, y + r);
  ctx.fill();
  circle(ctx, x, y, r * 0.87);
  ctx.fillStyle = main;
  ctx.fill();
  const inner = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r * 0.85);
  inner.addColorStop(0, "rgba(255,255,255,0.28)");
  inner.addColorStop(1, "rgba(0,0,0,0.18)");
  circle(ctx, x, y, r * 0.87);
  ctx.fillStyle = inner;
  ctx.fill();
  circle(ctx, x, y, r * 0.78);
  ctx.strokeStyle = "#f6d77a";
  ctx.lineWidth = 3;
  ctx.stroke();
  // ওপরের তারা
  const sc = stars || 1;
  for (let i = 0; i < sc; i++) {
    star(ctx, x + (i - (sc - 1) / 2) * r * 0.26, y - r * 0.52, r * 0.12, r * 0.05, 5);
    ctx.fillStyle = "#f6d77a";
    ctx.fill();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fffaf0";
  ctx.font = `400 ${Math.round(r * 0.4)}px ${SERIF}`;
  ctx.fillText(label, x, y + r * 0.08);
  ctx.font = `400 ${Math.round(r * 0.21)}px ${SANS}`;
  ctx.fillStyle = "#f6d77a";
  ctx.fillText(sub, x, y + r * 0.48);
  ctx.textBaseline = "alphabetic";
}

function laurel(ctx, x, y, r) {
  // সিলের দুই পাশে বৃত্তচাপ ধরে পাতা — নিচ থেকে উপরের দিকে মুখ করা
  [-1, 1].forEach((d) => {
    for (let i = 0; i < 9; i++) {
      const alpha = ((155 - i * 15) * Math.PI) / 180; // শীর্ষ থেকে মাপা কোণ: নিচ (155°) → ওপর (35°)
      const px = x + d * r * Math.sin(alpha);
      const py = y - r * Math.cos(alpha);
      const ang = Math.atan2(-Math.sin(alpha), d * -Math.cos(alpha)) + d * 0.55;
      withLeaf(ctx, px, py, ang, r * 0.3, r * 0.085, i % 2 ? "#12907f" : "#18a999", NAVY, 1.5);
    }
  });
}

/* ---------------- লেখা ---------------- */

function setFont(ctx, weight, px, family) {
  ctx.font = `${weight} ${Math.round(px)}px ${family}`;
}

/** maxW-এর মধ্যে আঁটানোর জন্য ফন্ট ছোট করে লেখে */
function fitText(ctx, text, x, y, weight, px, family, maxW, minPx = 22) {
  let size = px;
  setFont(ctx, weight, size, family);
  while (ctx.measureText(text).width > maxW && size > minPx) {
    size -= 2;
    setFont(ctx, weight, size, family);
  }
  ctx.fillText(text, x, y);
  return ctx.measureText(text).width;
}

/** রং/মোটা-সরু মেশানো অনুচ্ছেদ: parts = [{t, bold, color}]; মাঝ-সারিবদ্ধ, শব্দ ধরে ভাঙে */
function richParagraph(ctx, parts, cx, y, maxW, lineH, px) {
  const tokens = [];
  parts.forEach((p) => {
    String(p.t)
      .split(/\s+/)
      .filter(Boolean)
      .forEach((w) => tokens.push({ w, bold: !!p.bold, color: p.color || INK }));
  });
  const fontFor = (tk) => `400 ${px}px ${tk.bold ? SERIF : SANS}`;
  const lines = [];
  let cur = [];
  let curW = 0;
  tokens.forEach((tk) => {
    ctx.font = fontFor(tk);
    const w = ctx.measureText(tk.w).width;
    const sp = ctx.measureText(" ").width;
    if (cur.length && curW + sp + w > maxW) {
      lines.push({ items: cur, w: curW });
      cur = [];
      curW = 0;
    }
    curW += (cur.length ? sp : 0) + w;
    cur.push({ ...tk, width: w, sp });
  });
  if (cur.length) lines.push({ items: cur, w: curW });
  ctx.textAlign = "left";
  lines.forEach((ln, i) => {
    let x = cx - ln.w / 2;
    ln.items.forEach((tk, j) => {
      ctx.font = fontFor(tk);
      ctx.fillStyle = tk.color;
      ctx.fillText(tk.w, x, y + i * lineH);
      x += tk.width + (j < ln.items.length - 1 ? tk.sp : 0);
    });
  });
  return lines.length;
}

/** ছবি (signature) বক্সের ভেতরে অনুপাত ঠিক রেখে বসায়, নিচের মাঝ-বিন্দুতে */
function drawContained(ctx, img, cx, bottom, maxW, maxH) {
  const iw = img.width || img.naturalWidth;
  const ih = img.height || img.naturalHeight;
  if (!iw || !ih) return;
  const k = Math.min(maxW / iw, maxH / ih);
  const w = iw * k;
  const h = ih * k;
  ctx.drawImage(img, cx - w / 2, bottom - h, w, h);
}

/* ---------------- সাজ: আলোর রশ্মি, বান্টিং, ফিতা-ব্যানার, লেস-বর্ডার ---------------- */

function seeded(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** পার্টি-পতাকার সারি (বান্টিং) — ফ্রেমের ওপরে ঝোলানো */
function bunting(ctx, x0, x1, y, sag, skipFrom, skipTo) {
  const pt = (t) => {
    const x = x0 + (x1 - x0) * t;
    const yy = y + 4 * sag * t * (1 - t);
    return [x, yy];
  };
  ctx.strokeStyle = "#7a6a3a";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const [x, yy] = pt(i / 60);
    if (i === 0) ctx.moveTo(x, yy);
    else ctx.lineTo(x, yy);
  }
  ctx.stroke();
  const colors = [NAVY, MAGENTA, GOLD, TEAL, "#8a3fd0", "#f3cf6b"];
  const n = 26;
  for (let i = 1; i < n; i++) {
    const [x, yy] = pt(i / n);
    if (x > skipFrom && x < skipTo) continue;
    const c = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(x - 17, yy);
    ctx.lineTo(x + 17, yy);
    ctx.lineTo(x, yy + 44);
    ctx.closePath();
    ctx.fillStyle = c;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    star(ctx, x, yy + 15, 6, 2.6, 5);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fill();
  }
}

/** ফিতার ব্যানার (দুই প্রান্তে ভাঁজ ও V-কাটা) */
function ribbon(ctx, cx, cy, w, h, fill, text, font, textColor) {
  const tail = 56;
  // পেছনের লেজ
  [-1, 1].forEach((d) => {
    const xo = cx + d * (w / 2 - 4);
    ctx.beginPath();
    ctx.moveTo(xo, cy - h / 2 + 12);
    ctx.lineTo(xo + d * tail, cy - h / 2 + 12);
    ctx.lineTo(xo + d * (tail - 22), cy + 12);
    ctx.lineTo(xo + d * tail, cy + h / 2 + 12);
    ctx.lineTo(xo, cy + h / 2 + 12);
    ctx.closePath();
    ctx.fillStyle = "#0b0e33";
    ctx.fill();
    ctx.strokeStyle = metal(ctx, xo, cy, xo + d * tail, cy);
    ctx.lineWidth = 3;
    ctx.stroke();
  });
  // ভাঁজের ছায়া
  [-1, 1].forEach((d) => {
    const xo = cx + d * (w / 2);
    ctx.beginPath();
    ctx.moveTo(xo, cy + h / 2);
    ctx.lineTo(xo - d * 26, cy + h / 2);
    ctx.lineTo(xo, cy + h / 2 + 12);
    ctx.closePath();
    ctx.fillStyle = "#04051a";
    ctx.fill();
  });
  // মূল পটি
  const g = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
  g.addColorStop(0, "#2c3190");
  g.addColorStop(0.5, fill);
  g.addColorStop(1, "#0b0e33");
  ctx.fillStyle = g;
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  ctx.strokeStyle = metal(ctx, cx - w / 2, cy, cx + w / 2, cy);
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - w / 2 + 6, cy - h / 2 + 6, w - 12, h - 12);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = textColor;
  ctx.font = font;
  ctx.fillText(text, cx, cy + 2);
  ctx.textBaseline = "alphabetic";
}

/** লেসের মতো অর্ধবৃত্তের বর্ডার (ফ্রেমের ভেতরে) */
function laceBorder(ctx, inset, W, H) {
  const r = 11;
  ctx.strokeStyle = "rgba(185,129,15,0.75)";
  ctx.lineWidth = 2;
  for (let x = inset + 70; x < W - inset - 60; x += r * 2) {
    ctx.beginPath();
    ctx.arc(x, inset, r, 0, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, H - inset, r, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  for (let y = inset + 70; y < H - inset - 60; y += r * 2) {
    ctx.beginPath();
    ctx.arc(inset, y, r, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W - inset, y, r, Math.PI / 2, Math.PI * 1.5);
    ctx.stroke();
  }
}

/** কোণার অলংকরণ: পাপড়িযুক্ত পদক + ফিলিগ্রি চাপ */
function cornerRosette(ctx, x, y, sx) {
  // ফিলিগ্রি চাপ
  ctx.strokeStyle = "rgba(185,129,15,0.65)";
  ctx.lineWidth = 2.5;
  [96, 118, 140].forEach((rr) => {
    ctx.beginPath();
    ctx.arc(x, y, rr, sx > 0 ? 0 : Math.PI / 2, sx > 0 ? Math.PI / 2 : Math.PI);
    ctx.stroke();
  });
  // পাপড়ি
  for (let i = 0; i < 16; i++) {
    withLeaf(ctx, x, y, (i / 16) * Math.PI * 2, 58, 12.5, i % 2 ? "#f6d77a" : "#f4b52e", "#b9810f", 1.5);
  }
  circle(ctx, x, y, 48);
  ctx.fillStyle = metal(ctx, x - 48, y - 48, x + 48, y + 48);
  ctx.fill();
  circle(ctx, x, y, 40);
  ctx.fillStyle = MAGENTA;
  ctx.fill();
  const hl = ctx.createRadialGradient(x - 12, y - 14, 4, x, y, 40);
  hl.addColorStop(0, "rgba(255,255,255,0.35)");
  hl.addColorStop(1, "rgba(0,0,0,0.2)");
  circle(ctx, x, y, 40);
  ctx.fillStyle = hl;
  ctx.fill();
  star(ctx, x, y, 25, 10, 8, 0);
  ctx.fillStyle = "#fffaf0";
  ctx.fill();
  circle(ctx, x, y, 6);
  ctx.fillStyle = MAGENTA;
  ctx.fill();
}

/* ---------------- মূল সনদ ---------------- */

/**
 * data: { kind: "participation" | "winner", name, nameEn, className, institution, quizTitle, dateText, rank, serial, signers: [{name, designation}] }
 * imgs: { logo, signers: [Image|null, ...] }
 */
export function drawCertificate(ctx, data, imgs) {
  const W = CERT_W;
  const H = CERT_H;
  const winner = data.kind === "winner";
  const cx = W / 2;
  const en = data.lang === "en";
  const T = { ...(en ? DEFAULT_TEXTS_EN : DEFAULT_TEXTS) };
  Object.entries(data.texts || {}).forEach(([k, v]) => {
    if (typeof v === "string" && v.trim()) T[k] = v;
  });
  // ইংরেজি সনদে মূল নাম = ইংরেজি নাম (না থাকলে বাংলা); বাংলা সনদে বাংলা নামের নিচে ইংরেজি নাম
  const mainName = en ? prettyEnglishName(data.nameEn) || data.name : data.name;
  const nameEn = en ? "" : prettyEnglishName(data.nameEn);

  /* ১) কাগজ, দানা, আলো */
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  const rnd = seeded(2027);
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(120,90,40,${0.02 + rnd() * 0.04})`;
    ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
  }
  ctx.fillStyle = "rgba(21,26,79,0.05)";
  for (let y = 44; y < H; y += 32) for (let x = 44; x < W; x += 32) ctx.fillRect(x, y, 2, 2);
  const glow = ctx.createRadialGradient(cx, H * 0.5, 60, cx, H * 0.5, 800);
  glow.addColorStop(0, "rgba(255,255,250,0.85)");
  glow.addColorStop(0.5, "rgba(253,248,238,0.0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // নিচের মাঝ থেকে ছড়ানো আলোর রশ্মি ও মধ্যরাতের ঘড়ির ফিকে বলয়
  ctx.save();
  ctx.beginPath();
  ctx.rect(80, 80, W - 160, H - 160);
  ctx.clip();
  const sunX = cx;
  const sunY = H - 150;
  for (let i = 0; i < 28; i++) {
    const a0 = Math.PI + (i / 28) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.arc(sunX, sunY, 1100, a0, a0 + Math.PI / 56);
    ctx.closePath();
    ctx.fillStyle = "rgba(244,181,46,0.075)";
    ctx.fill();
  }
  circle(ctx, sunX, sunY, 300);
  const clockG = ctx.createRadialGradient(sunX, sunY, 20, sunX, sunY, 300);
  clockG.addColorStop(0, "rgba(21,26,79,0.12)");
  clockG.addColorStop(1, "rgba(21,26,79,0.03)");
  ctx.fillStyle = clockG;
  ctx.fill();
  ctx.strokeStyle = "rgba(185,129,15,0.30)";
  ctx.lineWidth = 3;
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(sunX + Math.cos(a) * 270, sunY + Math.sin(a) * 270);
    ctx.lineTo(sunX + Math.cos(a) * 296, sunY + Math.sin(a) * 296);
    ctx.stroke();
  }
  ctx.restore();

  // "২০২৭" জলছাপ
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(21,26,79,0.035)";
  setFont(ctx, 400, 420, SERIF);
  ctx.fillText("২০২৭", cx, H * 0.55 + 130);

  // ফিকে আতশবাজি ও কনফেটি (শুধু ধারের দিকে, লেখার জায়গা ফাঁকা রেখে)
  fireBurst(ctx, 330, 520, 120, MAGENTA, GOLD, 16, 0.1);
  fireBurst(ctx, W - 330, 470, 135, TEAL, GOLD, 18, 0.1);
  fireBurst(ctx, W - 250, 960, 90, GOLD_DARK, MAGENTA, 12, 0.1);
  const conf = ["#f4b52e", "#d81b60", "#18a999", "#8a3fd0"];
  for (let i = 0; i < 90; i++) {
    const x = 110 + rnd() * (W - 220);
    const y = 110 + rnd() * (H - 220);
    const inMargin = x < 260 || x > W - 260 || y < 170;
    if (!inMargin) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rnd() * Math.PI);
    ctx.fillStyle = conf[i % conf.length];
    ctx.globalAlpha = 0.3;
    ctx.fillRect(-7, -3.5, 14, 7);
    ctx.restore();
  }

  // শহরের স্কাইলাইন (নিচে, ফিকে)
  skyline(ctx, 100, W - 100, H - 92, "rgba(21,26,79,0.055)");
  ctx.fillStyle = "rgba(21,26,79,0.08)";
  ctx.fillRect(100, H - 92, W - 200, 12);

  // কোণার অন্ধকার ভিনিয়েট
  const vg = ctx.createRadialGradient(cx, H / 2, H * 0.5, cx, H / 2, H * 1.0);
  vg.addColorStop(0, "rgba(21,26,79,0)");
  vg.addColorStop(1, "rgba(21,26,79,0.10)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  /* ২) ফ্রেম */
  ctx.lineWidth = 26;
  ctx.strokeStyle = NAVY;
  ctx.strokeRect(41, 41, W - 82, H - 82);
  ctx.lineWidth = 5;
  ctx.strokeStyle = metal(ctx, 0, 0, W, H);
  ctx.strokeRect(63, 63, W - 126, H - 126);
  ctx.lineWidth = 2;
  ctx.strokeStyle = MAGENTA;
  ctx.strokeRect(74, 74, W - 148, H - 148);
  laceBorder(ctx, 86, W, H);
  ctx.fillStyle = metal(ctx, 0, 0, W, 0);
  for (let x = 120; x < W - 100; x += 46) {
    circle(ctx, x, 41, 4.4);
    ctx.fill();
    circle(ctx, x, H - 41, 4.4);
    ctx.fill();
  }
  for (let y = 120; y < H - 100; y += 46) {
    circle(ctx, 41, y, 4.4);
    ctx.fill();
    circle(ctx, W - 41, y, 4.4);
    ctx.fill();
  }
  cornerRosette(ctx, 80, 80, 1);
  cornerRosette(ctx, W - 80, 80, -1);
  cornerRosette(ctx, 80, H - 80, 1);
  cornerRosette(ctx, W - 80, H - 80, -1);

  /* ৩) বান্টিং + লোগো */
  bunting(ctx, 170, W - 170, 98, 40, cx - 130, cx + 130);

  const logoY = 210;
  // সোনালি আভা
  const lg = ctx.createRadialGradient(cx, logoY, 70, cx, logoY, 130);
  lg.addColorStop(0, "rgba(244,181,46,0.35)");
  lg.addColorStop(1, "rgba(244,181,46,0)");
  circle(ctx, cx, logoY, 130);
  ctx.fillStyle = lg;
  ctx.fill();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    circle(ctx, cx + Math.cos(a) * 83, logoY + Math.sin(a) * 83, 4.3);
    ctx.fillStyle = metal(ctx, cx - 90, logoY - 90, cx + 90, logoY + 90);
    ctx.fill();
  }
  circle(ctx, cx, logoY, 76);
  ctx.fillStyle = metal(ctx, cx - 76, logoY - 76, cx + 76, logoY + 76);
  ctx.fill();
  circle(ctx, cx, logoY, 69);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  if (imgs.logo) {
    ctx.save();
    circle(ctx, cx, logoY, 66);
    ctx.clip();
    ctx.drawImage(imgs.logo, cx - 66, logoY - 66, 132, 132);
    ctx.restore();
  }
  // দুই পাশে আতশবাজি ও ঝিলিক-তারা
  fireBurst(ctx, cx - 322, logoY + 8, 66, MAGENTA, GOLD, 14);
  sparkle(ctx, cx - 250, logoY - 52, 16, GOLD);
  sparkle(ctx, cx - 396, logoY + 62, 12, TEAL);
  if (data.verifyUrl) {
    drawQr(ctx, data.verifyUrl, cx + 322, logoY + 30, 96);
    ctx.textAlign = "center";
    ctx.fillStyle = "#4a4f86";
    setFont(ctx, 400, 17, SANS);
    ctx.fillText(en ? "Scan to verify" : "স্ক্যান করে যাচাই করুন", cx + 322, logoY + 108);
  } else fireBurst(ctx, cx + 322, logoY + 8, 66, TEAL, GOLD, 14);
  sparkle(ctx, cx + 250, logoY - 52, 16, GOLD);
  sparkle(ctx, cx + 396, logoY + 62, 12, MAGENTA);

  ctx.textAlign = "center";
  ctx.fillStyle = NAVY;
  fitText(ctx, T.orgName, cx, 334, 400, 40, SERIF, 520, 22);

  /* ৪) শিরোনাম */
  ctx.save();
  const tg = ctx.createLinearGradient(cx - 380, 380, cx + 380, 440);
  tg.addColorStop(0, "#9c1048");
  tg.addColorStop(0.5, "#e0206a");
  tg.addColorStop(1, "#9c1048");
  ctx.fillStyle = tg;
  setFont(ctx, 400, 108, SERIF);
  ctx.shadowColor = "rgba(185,129,15,0.65)";
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 4;
  fitText(ctx, winner ? T.titleWinner : T.titleParticipation, cx, 428, 400, 108, SERIF, 980, 48);
  ctx.restore();

  // অলংকৃত রেখা
  [-1, 1].forEach((d) => {
    ctx.strokeStyle = metal(ctx, cx, 0, cx + d * 330, 0);
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx + d * 38, 456);
    ctx.lineTo(cx + d * 330, 456);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + d * 38, 463);
    ctx.lineTo(cx + d * 300, 463);
    ctx.stroke();
    circle(ctx, cx + d * 348, 456, 7);
    ctx.fillStyle = MAGENTA;
    ctx.fill();
    circle(ctx, cx + d * 372, 456, 4);
    ctx.fillStyle = GOLD;
    ctx.fill();
  });
  star(ctx, cx, 458, 26, 11, 8, 0);
  ctx.fillStyle = metal(ctx, cx - 26, 430, cx + 26, 486);
  ctx.fill();

  ribbon(ctx, cx, 512, 700, 46, NAVY, fillText(T.ribbon, data), `400 31px ${SANS}`, "#fff3c9");

  /* ৫) দুই পাশ: আতশবাজি + সিল */
  const sealY = 632;
  if (winner) {
    laurel(ctx, W - 250, sealY + 6, 128);
    seal(ctx, W - 250, sealY, 92, MAGENTA, en ? ordinalEn(data.rank) : rankWord(data.rank), en ? "Place" : "স্থান", 3);
  } else {
    seal(ctx, W - 250, sealY, 92, NAVY, en ? "2027" : "অংশ", en ? "Participant" : "গ্রহণ", 1);
  }
  fireBurst(ctx, 215, sealY + 6, 88, MAGENTA, GOLD, 16);
  sparkle(ctx, 120, sealY - 96, 15, TEAL);
  sparkle(ctx, 318, sealY - 70, 18, GOLD);
  sparkle(ctx, 150, sealY + 150, 20, GOLD);
  sparkle(ctx, 262, sealY + 196, 13, MAGENTA);

  /* ৬) প্রাপকের তথ্য */
  const hasEn = !!nameEn;
  const nameY = hasEn ? 668 : 694;
  ctx.textAlign = "center";
  ctx.fillStyle = "#3b3f66";
  fitText(ctx, T.lead, cx, hasEn ? 590 : 600, 400, 34, SANS, 1100, 20);

  // নাম (হালকা এমবস)
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  fitText(ctx, mainName, cx + 2, nameY + 2, 400, hasEn ? 84 : 90, SERIF, 960, 40);
  ctx.fillStyle = NAVY;
  const nameW = fitText(ctx, mainName, cx, nameY, 400, hasEn ? 84 : 90, SERIF, 960, 40);
  let enW = 0;
  if (hasEn) {
    ctx.fillStyle = "#4a4f86";
    enW = fitText(ctx, nameEn, cx, nameY + 56, 400, 44, SERIF, 900, 24);
  }
  const lineYU = hasEn ? nameY + 78 : 714;
  const ux = Math.max(320, Math.max(nameW, enW) + 150);
  const grad = ctx.createLinearGradient(cx - ux / 2, 0, cx + ux / 2, 0);
  grad.addColorStop(0, "rgba(244,181,46,0)");
  grad.addColorStop(0.2, "#f4b52e");
  grad.addColorStop(0.5, "#fbe08a");
  grad.addColorStop(0.8, "#f4b52e");
  grad.addColorStop(1, "rgba(244,181,46,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(cx - ux / 2, lineYU, ux, 4);
  star(ctx, cx, lineYU + 2, 9, 4, 4, 0);
  ctx.fillStyle = MAGENTA;
  ctx.fill();

  ctx.fillStyle = "#363a62";
  const classLine = en
    ? [classLabelEn(data.className), data.institutionEn || data.institution].filter(Boolean).join("  ·  ")
    : `${classLabel(data.className)}  ·  ${data.institution}`;
  fitText(ctx, classLine, cx, lineYU + 50, 400, 35, SANS, 1180, 22);

  const parts = templateParts(fillText(winner ? T.bodyWinner : T.bodyParticipation, data), winner ? MAGENTA : NAVY);
  richParagraph(ctx, parts, cx, hasEn ? lineYU + 112 : 826, 1150, hasEn ? 44 : 47, hasEn ? 30 : 31);

  /* ৭) স্বাক্ষর */
  const signers = (data.signers || []).slice(0, 3);
  const lineY = H - 214;
  const xs = signers.length <= 1 ? [cx] : signers.length === 2 ? [W * 0.31, W * 0.69] : [W * 0.2, W * 0.5, W * 0.8];
  const list = signers.length ? signers : [{ name: "", designation: "আয়োজক, অগ্রদূত" }];
  list.forEach((sg, i) => {
    const x = xs[i] ?? cx;
    const img = imgs.signers && imgs.signers[i];
    if (img) drawContained(ctx, img, x, lineY - 4, 215, 62);
    const lg2 = ctx.createLinearGradient(x - 190, 0, x + 190, 0);
    lg2.addColorStop(0, "rgba(43,46,80,0)");
    lg2.addColorStop(0.15, "#2b2e50");
    lg2.addColorStop(0.85, "#2b2e50");
    lg2.addColorStop(1, "rgba(43,46,80,0)");
    ctx.fillStyle = lg2;
    ctx.fillRect(x - 190, lineY, 380, 2.5);
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    if (sg.name) fitText(ctx, sg.name, x, lineY + 40, 400, 33, SERIF, 380, 20);
    ctx.fillStyle = "#4b4f78";
    fitText(ctx, sg.designation || "", x, lineY + (sg.name ? 76 : 40), 400, 25, SANS, 380, 16);
  });

  /* ৮) পাদটীকা */
  ctx.textAlign = "center";
  setFont(ctx, 400, 18, SANS);
  ctx.fillStyle = "rgba(90,96,140,0.75)";
  const foot = [data.dateText ? data.dateText : "", data.serial ? `${en ? "Serial No." : "নং"} ${data.serial}` : ""].filter(Boolean).join("   ·   ");
  ctx.fillText(foot, cx, H - 106);
}
