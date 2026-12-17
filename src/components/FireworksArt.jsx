/** নববর্ষের আতশবাজি ও শহরের স্কাইলাইনের সরল ছবি (SVG) — হিরোর পেছনে পুরো জায়গা জুড়ে বসানো হয়। */

// প্রতিটি বিস্ফোরণ: কেন্দ্র (x, y), ব্যাসার্ধ, রং, রশ্মির সংখ্যা, অ্যানিমেশনের দেরি (সেকেন্ড)
const BURSTS = [
  { x: 520, y: 70, r: 60, c: "#f4b52e", n: 14, d: 0 },
  { x: 60, y: 70, r: 50, c: "#ff5c93", n: 12, d: 1.6 },
  { x: 620, y: 190, r: 86, c: "#18d6c0", n: 16, d: 3.1 },
  { x: 840, y: 110, r: 66, c: "#f4b52e", n: 12, d: 0.9 },
  { x: 440, y: 330, r: 40, c: "#ff5c93", n: 10, d: 2.4 },
  { x: 930, y: 300, r: 52, c: "#8fb4ff", n: 12, d: 3.8 },
];

// ছোট ছোট কনফেটি টুকরো (x, y, ঘূর্ণন, রং)
const CONFETTI = [
  [80, 60, 20, "#f4b52e"], [210, 40, -30, "#ff5c93"], [350, 200, 45, "#18d6c0"], [520, 40, 10, "#f4b52e"],
  [700, 70, -20, "#ff5c93"], [780, 250, 60, "#18d6c0"], [900, 40, 25, "#8fb4ff"], [960, 190, -45, "#f4b52e"],
  [60, 330, 35, "#18d6c0"], [470, 330, -15, "#ff5c93"], [610, 360, 50, "#f4b52e"], [990, 360, 15, "#ff5c93"],
];

// স্কাইলাইনের দালান: [x, চওড়া, উচ্চতা]
const BUILDINGS = [
  [0, 70, 70], [70, 48, 110], [118, 64, 84], [182, 40, 130], [222, 76, 96], [298, 52, 70], [350, 60, 118], [410, 46, 88],
  [456, 80, 64], [536, 50, 124], [586, 66, 92], [652, 44, 74], [696, 72, 112], [768, 52, 86], [820, 60, 128], [880, 48, 80],
  [928, 72, 100], [1000, 40, 66],
];

function Burst({ x, y, r, c, n, d }) {
  const rays = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x1 = x + Math.cos(a) * r * 0.32;
    const y1 = y + Math.sin(a) * r * 0.32;
    const x2 = x + Math.cos(a) * r;
    const y2 = y + Math.sin(a) * r;
    rays.push(
      <g key={i}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth="2.4" strokeLinecap="round" />
        <circle cx={x + Math.cos(a) * r * 1.16} cy={y + Math.sin(a) * r * 1.16} r="3" fill={c} />
      </g>
    );
  }
  return (
    <g className="nq-burst" style={{ animationDelay: `${d}s` }}>
      {rays}
      <circle cx={x} cy={y} r="5" fill="#fff6d6" />
    </g>
  );
}

export default function FireworksArt({ className = "" }) {
  return (
    <svg viewBox="0 0 1000 420" className={className} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="nq-city" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#0d1038" stopOpacity="0.9" />
          <stop offset="1" stopColor="#05061c" stopOpacity="1" />
        </linearGradient>
      </defs>

      {BURSTS.map((b, i) => (
        <Burst key={i} {...b} />
      ))}

      {CONFETTI.map(([x, y, rot, c], i) => (
        <rect key={i} x={x} y={y} width="9" height="5" rx="1" fill={c} opacity="0.75" transform={`rotate(${rot} ${x} ${y})`} />
      ))}

      {/* শহরের স্কাইলাইন */}
      <g fill="url(#nq-city)">
        {BUILDINGS.map(([x, w, h], i) => (
          <rect key={i} x={x} y={420 - h} width={w} height={h} />
        ))}
        <rect x="0" y="404" width="1000" height="16" />
      </g>
      {/* জানালার আলো */}
      <g fill="#f4b52e" opacity="0.55">
        {BUILDINGS.map(([x, w, h], i) =>
          [0, 1, 2].map((k) => (
            <rect key={`${i}-${k}`} x={x + 9 + ((i + k) % 2) * 14} y={420 - h + 14 + k * 22} width="5" height="7" opacity={(i + k) % 3 === 0 ? 0.25 : 0.9} />
          ))
        )}
      </g>
    </svg>
  );
}
