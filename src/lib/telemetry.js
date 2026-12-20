// পরীক্ষার সময় আচরণ-তথ্য (টেলিমেট্রি) ও ডিভাইস-পরিচিতি।
// উদ্দেশ্য: দ্বিতীয় ডিভাইসে প্রশ্নের ছবি তুলে উত্তর আনার মতো আচরণের ধরন সার্ভারে বিশ্লেষণ করা (admin ‘🔍 রিভিউ’ ট্যাব)।
// কিবোর্ডে কী টিপলেন তা রেকর্ড হয় না — শুধু প্রতি প্রশ্নে "কয়বার ছুঁলেন/নড়ালেন" তার সংখ্যা ও সময়।

function fnv(str, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** ব্রাউজার/ডিভাইসের বৈশিষ্ট্য থেকে ছোট হ্যাশ (৩২ হেক্স)। একই মডেলের দুটি ফোনে মিলে যেতে পারে — তাই এটা শুধু সংকেত, প্রমাণ নয়। */
export function deviceFingerprint() {
  try {
    const n = navigator;
    const s = window.screen || {};
    const parts = [
      n.userAgent, n.platform, (n.languages || [n.language]).join(","), n.hardwareConcurrency, n.deviceMemory, n.maxTouchPoints,
      s.width, s.height, s.colorDepth, window.devicePixelRatio, Intl.DateTimeFormat().resolvedOptions().timeZone, new Date().getTimezoneOffset(),
    ];
    try {
      const c = document.createElement("canvas");
      c.width = 220;
      c.height = 40;
      const x = c.getContext("2d");
      x.textBaseline = "top";
      x.font = "16px Arial";
      x.fillStyle = "#f60";
      x.fillRect(10, 5, 90, 25);
      x.fillStyle = "#069";
      x.fillText("নববর্ষ ২০২৭ Quiz ✓", 4, 8);
      parts.push(c.toDataURL().slice(-120));
      const gl = document.createElement("canvas").getContext("webgl");
      const ext = gl && gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) parts.push(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL), gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
    } catch {
      /* ক্যানভাস/WebGL না পেলেও চলবে */
    }
    const str = parts.join("|");
    return [fnv(str, 2166136261), fnv(str, 5381), fnv(str.split("").reverse().join(""), 33), fnv(str, 7919)].map((v) => v.toString(16).padStart(8, "0")).join("");
  } catch {
    return "";
  }
}

/** পাবলিক আইপি (অ্যাপস স্ক্রিপ্ট ক্লায়েন্টের আইপি দেখতে পায় না, তাই তৃতীয় পক্ষের সাধারণ সেবা)। ৩ সেকেন্ডে না পেলে চুপচাপ বাদ। */
export async function fetchPublicIp() {
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 3000);
    const r = await fetch("https://api64.ipify.org?format=json", { signal: ctrl.signal, cache: "no-store" });
    clearTimeout(to);
    const j = await r.json();
    return /^[0-9a-fA-F:.]{3,45}$/.test(j.ip || "") ? j.ip : "";
  } catch {
    return "";
  }
}

/** প্রশ্নভিত্তিক টেলিমেট্রি সংগ্রাহক। সব সময় পরীক্ষা-শুরু থেকে মিলিসেকেন্ডে (সার্ভারের ঘড়ি ধরে) */
export function createTelemetry(getRelNow) {
  const map = {}; // qid → [shown, firstInteraction, answered, interactions, viewMs]
  const dirty = new Set();
  let currentQid = null;
  const ensure = (qid) => (map[qid] ||= [null, null, null, 0, 0]);

  return {
    show(qid) {
      currentQid = qid;
      const e = ensure(qid);
      if (e[0] === null) {
        e[0] = getRelNow();
        dirty.add(qid);
      }
    },
    interact() {
      if (!currentQid) return;
      const e = ensure(currentQid);
      if (e[1] === null) e[1] = getRelNow();
      e[3] += 1;
      dirty.add(currentQid);
    },
    answered(qid) {
      const e = ensure(qid);
      if (e[2] === null) e[2] = getRelNow();
      dirty.add(qid);
    },
    view(ms) {
      if (!currentQid) return;
      ensure(currentQid)[4] += ms;
      dirty.add(currentQid);
    },
    /** সিঙ্কের জন্য শুধু বদলানো অংশ; ব্যর্থ হলে restore() */
    take(all = false) {
      const out = {};
      (all ? Object.keys(map) : [...dirty]).forEach((q) => (out[q] = map[q].slice()));
      dirty.clear();
      return out;
    },
    restore(taken) {
      Object.keys(taken).forEach((q) => dirty.add(q));
    },
  };
}
