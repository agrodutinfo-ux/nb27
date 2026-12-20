import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { bn, fmtDuration } from "../../lib/format";
import { Badge, Btn, Field, Modal, Msg } from "./ui";
import { AttemptDetail, EVENT_LABEL, QuizSelect } from "./MonitorTab";
import Loader from "../../components/Loader";

const SIGNALS = [
  ["rhythm", "ছন্দ", "সব প্রশ্নে প্রায় সমান সময় / পড়ার আগেই উত্তর"],
  ["idle", "নিষ্ক্রিয়তা", "অনেকক্ষণ নড়াচড়া নেই, তারপর হঠাৎ উত্তর"],
  ["fit", "কঠিন-সহজ অসঙ্গতি", "কঠিন প্রশ্ন ঠিক, সহজ ভুল"],
  ["match", "মিলে যাওয়া উত্তর", "অন্য কারও সাথে একই ভুল উত্তর ও কাছাকাছি সময়ে জমা"],
  ["focus", "ফোকাস/নিয়ম", "ট্যাব-বদল, ফুলস্ক্রিন ছাড়া, ডিভাইস বদল ইত্যাদি"],
  ["device", "ডিভাইস", "একই ডিভাইস/নেটওয়ার্ক থেকে একাধিক জন"],
];

const LEVEL = { high: ["উচ্চ ঝুঁকি", "red"], mid: ["মাঝারি", "gold"], low: ["স্বাভাবিক", "green"] };

function RiskBadge({ r }) {
  const [label, tone] = LEVEL[r.level];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`rounded-lg px-2.5 py-1 font-display text-base font-extrabold tabular-nums ${r.level === "high" ? "bg-[var(--color-redpen)] text-white" : r.level === "mid" ? "bg-[var(--color-marigold)] text-[var(--color-ink-dark)]" : "bg-[var(--color-greenpen)]/15 text-[var(--color-greenpen)]"}`}>{bn(r.risk)}%</span>
      <Badge tone={tone}>{label}</Badge>
    </span>
  );
}

function SignalBars({ signals }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1">
      {SIGNALS.map(([k, label, tip]) => {
        const v = signals[k];
        return (
          <span key={k} title={tip} className="flex items-center gap-1 text-[0.68rem] text-[var(--color-text)]/75">
            {label}
            <span className="inline-block h-1.5 w-10 overflow-hidden rounded bg-[var(--color-paper-line)]">
              <span className={`block h-full ${v === null ? "" : v >= 0.7 ? "bg-[var(--color-redpen)]" : v >= 0.4 ? "bg-[var(--color-marigold)]" : "bg-[var(--color-greenpen)]"}`} style={{ width: `${v === null ? 0 : Math.max(4, v * 100)}%` }} />
            </span>
            {v === null && <i className="opacity-60">নেই</i>}
          </span>
        );
      })}
    </div>
  );
}

/** নম্বর কাটার ফর্ম — ফলাফল ট্যাব থেকেও ব্যবহার হয় */
export function PenaltyModal({ row, total, call, onClose, onDone }) {
  const current = row.rawScore !== null && row.rawScore !== undefined ? row.rawScore : row.score;
  const [pen, setPen] = useState(String(row.penalty || ""));
  const [note, setNote] = useState(row.penaltyNote || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const p = Math.max(0, +pen || 0);
  const newScore = Math.round((current - p) * 100) / 100;

  async function save(value) {
    setBusy(true);
    setMsg(null);
    const res = await call((t) => api.adminSetPenalty(t, { attemptId: row.id, penalty: value, note }));
    setBusy(false);
    if (res.ok) onDone(res.data);
    else setMsg({ type: "err", text: res.message });
  }

  return (
    <Modal title={`${row.name} — নম্বর কর্তন`} onClose={onClose}>
      <div className="space-y-3 text-sm">
        <p className="rounded-lg bg-[var(--color-marigold)]/20 px-3 py-2 text-xs text-[var(--color-marigold-dark)]">
          আসল নম্বর <b>{bn(current)}</b>{total ? ` / ${bn(total)}` : ""} ঠিক থাকে, শুধু চূড়ান্ত নম্বর থেকে কাটা হয়। কর্তনের পর র‍্যাংক, বিজয়ী তালিকা, সনদ ও ফলাফল-ইমেইল নতুন নম্বর ধরে হবে। শিক্ষার্থী প্রোফাইলে কর্তনের পরিমাণ দেখবে (কারণ নয়)। আপনার কাজটি অডিট লগে লেখা থাকবে।
        </p>
        <Field label="কত নম্বর কাটবেন" hint="০ দিয়ে সংরক্ষণ করলে কর্তন ফেরত যায়।">
          <input type="number" min="0" step="0.25" className="input" value={pen} onChange={(e) => setPen(e.target.value)} autoFocus />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {[0.5, 1, 2, 5, 10].map((v) => (
            <Btn key={v} tone="ghost" type="button" onClick={() => setPen(String(v))}>−{bn(v)}</Btn>
          ))}
        </div>
        <Field label="কারণ (অডিট লগে থাকবে)">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="যেমনঃ একাধিকবার ফুলস্ক্রিন ছেড়েছে ও উত্তরের ধরন সন্দেহজনক" maxLength={200} />
        </Field>
        <p className="rounded-lg border-2 border-dashed border-[var(--color-ink)]/30 px-3 py-2 font-display font-bold">
          নম্বর: {bn(row.score)} → <span className="text-[var(--color-redpen)]">{bn(newScore)}</span>
        </p>
        <Msg msg={msg} />
        <div className="flex flex-wrap justify-end gap-2">
          {row.penalty > 0 && <Btn tone="ghost" disabled={busy} onClick={() => save(0)}>কর্তন ফেরত নিন</Btn>}
          <Btn tone="ghost" onClick={onClose}>বাতিল</Btn>
          <Btn tone="red" disabled={busy || (p === 0 && !row.penalty)} onClick={() => save(p)}>{busy ? "সংরক্ষণ…" : "সংরক্ষণ করুন"}</Btn>
        </div>
      </div>
    </Modal>
  );
}

/** একজনের সময়-রেখা: প্রশ্নভিত্তিক সময়, নড়াচড়া, কঠিনতা + ঘটনার তালিকা */
function TimelineModal({ row, call, onClose }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    call((t) => api.adminReviewDetail(t, row.id)).then((res) => {
      if (!live) return;
      if (res.ok) setD(res.data);
      else setErr(res.message || "আনা যায়নি");
    });
    return () => {
      live = false;
    };
  }, [call, row.id]);

  const maxDur = d ? Math.max(10, ...d.rows.map((r) => r.dur || 0)) : 10;
  const time = (ms) => new Date(ms).toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <Modal title={`${row.name} — সময়-রেখা ও ঘটনা`} onClose={onClose} wide>
      {!d && !err && <Loader />}
      {err && <Msg msg={{ type: "err", text: err }} />}
      {d && (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge r={row} />
            <Badge tone="blue">নম্বর {bn(row.score)}</Badge>
            {row.penalty > 0 && <Badge tone="red">কর্তন −{bn(row.penalty)}</Badge>}
            {d.coarse && <Badge tone="gold">টেলিমেট্রি নেই — সময় মোটামুটি অনুমান</Badge>}
            {d.fp && <Badge tone="gray">ডিভাইস #{d.fp}</Badge>}
            {d.ip && <Badge tone="gray">আইপি {d.ip}</Badge>}
          </div>

          {row.reasons.length > 0 && (
            <ul className="list-disc space-y-0.5 rounded-lg bg-[var(--color-redpen)]/6 py-2 pl-7 pr-3 text-xs">
              {row.reasons.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          )}

          <div>
            <p className="font-display text-sm font-bold text-[var(--color-ink)]">প্রশ্নভিত্তিক সময় (সেকেন্ড) — বারের দৈর্ঘ্য = সময় নেওয়া; কালো দাগ = পড়তে লাগার কথা</p>
            <div className="mt-2 max-h-[46vh] space-y-1 overflow-auto pr-1">
              {d.rows.map((r) => (
                <div key={r.pos} className="grid grid-cols-[1.6rem_1fr_auto] items-center gap-2 text-xs">
                  <span className="text-right font-bold">{bn(r.pos)}</span>
                  <div className="relative h-5 rounded bg-[var(--color-paper-line)]/60" title={r.text}>
                    {r.dur !== null && (
                      <div className={`h-full rounded ${r.correct === true ? "bg-[var(--color-greenpen)]/70" : r.correct === false ? "bg-[var(--color-redpen)]/65" : "bg-[var(--color-ink)]/40"}`} style={{ width: `${Math.min(100, (r.dur / maxDur) * 100)}%` }} />
                    )}
                    <div className="absolute top-0 h-full w-0.5 bg-black" style={{ left: `${Math.min(100, (r.read / maxDur) * 100)}%` }} />
                  </div>
                  <span className="whitespace-nowrap text-[0.7rem]">
                    {r.dur === null ? "—" : `${bn(r.dur)}সে.`}
                    {r.n !== null && ` · নড়া ${bn(r.n)}`}
                    {r.idle !== null && r.idle >= 6 && <b className="text-[var(--color-redpen)]"> · স্থির {bn(r.idle)}সে.</b>}
                    {r.p !== null && ` · ${bn(r.p)}% ঠিক করেছে`}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-1 text-[0.7rem] text-[var(--color-text)]/60">সবুজ = ঠিক, লাল = ভুল, ধূসর = উত্তর দেয়নি। কঠিন প্রশ্ন (কম % ঠিক) ঠিক কিন্তু সহজ (বেশি % ঠিক) ভুল — এমন ধরনই সন্দেহজনক।</p>
          </div>

          {d.events.length > 0 && (
            <div className="rounded-lg border border-[var(--color-redpen)]/30 bg-[var(--color-redpen)]/5 p-3">
              <p className="font-display text-sm font-bold text-[var(--color-redpen)]">ঘটনার তালিকা (সময়ক্রমে)</p>
              <ul className="mt-1 max-h-40 overflow-auto text-xs">
                {d.events.map((e, i) => (
                  <li key={i}>{time(e.t)} — {EVENT_LABEL[e.type] || e.type}{e.detail ? ` (${e.detail})` : ""}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function RowCard({ r, rank, onTimeline, onDetail, onPenalty, onMark }) {
  return (
    <div className={`rounded-xl border-2 bg-white p-3 ${r.level === "high" ? "border-[var(--color-redpen)]/60" : r.level === "mid" ? "border-[var(--color-marigold)]/70" : "border-[var(--color-paper-line)]"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-base font-extrabold text-[var(--color-ink)]">
            {rank ? <span className="mr-1.5 rounded bg-[var(--color-ink)] px-1.5 py-0.5 text-xs text-white">#{bn(r.rank)}</span> : null}
            {r.name}
          </p>
          <p className="text-xs text-[var(--color-text)]/70">{r.className} · {r.institution} · {r.phone}</p>
        </div>
        <RiskBadge r={r} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        <Badge tone="blue">নম্বর {bn(r.score)}{r.penalty > 0 ? ` (আসল ${bn(r.rawScore)}, −${bn(r.penalty)})` : ""}</Badge>
        <Badge tone="gray">সঠিক {bn(r.correct)} · ভুল {bn(r.wrong)} · বাকি {bn(r.unanswered)}</Badge>
        <Badge tone="gray">সময় {fmtDuration(r.timeMs)}</Badge>
        {r.avgSec > 0 && <Badge tone="gray">গড় {bn(r.avgSec)} সে./প্রশ্ন{r.cv !== null ? ` · বিচ্যুতি ${bn(Math.round(r.cv * 100))}%` : ""}</Badge>}
        {r.reviewStatus === "cleared" && <Badge tone="green">✓ যাচাই: ঠিক আছে</Badge>}
        {r.reviewStatus === "flagged" && <Badge tone="red">⚑ সন্দেহজনক চিহ্নিত</Badge>}
        {r.status === "auto_submitted" && <Badge tone="red">স্বয়ংক্রিয় জমা</Badge>}
        {!r.hasTele && <Badge tone="gold">টেলিমেট্রি নেই</Badge>}
      </div>
      <div className="mt-2">
        <SignalBars signals={r.signals} />
      </div>
      {r.reasons.length > 0 && (
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-[var(--color-text)]">
          {r.reasons.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      )}
      {r.penaltyNote && <p className="mt-1 text-xs text-[var(--color-redpen)]">কর্তনের কারণ: {r.penaltyNote}</p>}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Btn tone="ghost" onClick={() => onTimeline(r)}>📈 সময়-রেখা</Btn>
        <Btn tone="ghost" onClick={() => onDetail(r)}>📄 উত্তর দেখুন</Btn>
        <Btn tone="red" onClick={() => onPenalty(r)}>− নম্বর কাটুন</Btn>
        <Btn tone="green" onClick={() => onMark(r, r.reviewStatus === "cleared" ? "" : "cleared")}>{r.reviewStatus === "cleared" ? "✓ ঠিক আছে (মুছুন)" : "✓ ঠিক আছে"}</Btn>
        <Btn tone="gold" onClick={() => onMark(r, r.reviewStatus === "flagged" ? "" : "flagged")}>{r.reviewStatus === "flagged" ? "⚑ চিহ্ন মুছুন" : "⚑ সন্দেহজনক"}</Btn>
      </div>
    </div>
  );
}

export default function ReviewTab({ call }) {
  const [quizId, setQuizId] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [sub, setSub] = useState("list");
  const [filter, setFilter] = useState("risky");
  const [q, setQ] = useState("");
  const [topN, setTopN] = useState(10);
  const [timeline, setTimeline] = useState(null);
  const [detail, setDetail] = useState(null);
  const [penalty, setPenalty] = useState(null);
  const [msg, setMsg] = useState(null);
  const [help, setHelp] = useState(false);

  const load = useCallback(async () => {
    if (!quizId) return;
    setData(null);
    setError("");
    const res = await call((t) => api.adminRiskReview(t, quizId));
    if (res.ok) setData(res.data);
    else setError(res.message || "বিশ্লেষণ করা যায়নি।");
  }, [call, quizId]);

  useEffect(() => {
    load();
  }, [load]);

  async function mark(r, status) {
    const res = await call((t) => api.adminReviewMark(t, { attemptId: r.id, status, note: "" }));
    if (res.ok) {
      setData((d) => ({ ...d, rows: d.rows.map((x) => (x.id === r.id ? { ...x, reviewStatus: status } : x)) }));
      setMsg({ type: "ok", text: `${r.name}: ${status === "cleared" ? "‘ঠিক আছে’ চিহ্নিত" : status === "flagged" ? "‘সন্দেহজনক’ চিহ্নিত" : "চিহ্ন মোছা হয়েছে"}।` });
    } else setMsg({ type: "err", text: res.message });
  }

  async function openDetail(r) {
    setDetail({ row: r, loading: true });
    const res = await call((t) => api.adminAttemptDetail(t, r.id));
    if (res.ok) setDetail({ row: { ...r, className: r.className, institution: r.institution, phone: r.phone }, ...res.data });
    else setDetail({ row: r, error: res.message });
  }

  const total = data ? data.quiz.questionCount * data.quiz.marksPerQuestion : 0;

  const shown = useMemo(() => {
    if (!data) return [];
    const s = q.trim().toLowerCase();
    return data.rows.filter((r) => {
      if (s && !(`${r.name} ${r.phone} ${r.institution}`.toLowerCase().includes(s))) return false;
      if (filter === "high") return r.level === "high";
      if (filter === "risky") return r.level !== "low";
      if (filter === "flagged") return r.reviewStatus === "flagged";
      if (filter === "penalty") return r.penalty > 0;
      return true;
    });
  }, [data, filter, q]);

  const winners = useMemo(() => (data ? data.rows.slice().sort((a, b) => a.rank - b.rank).slice(0, topN) : []), [data, topN]);
  const winnersCleared = winners.filter((w) => w.reviewStatus === "cleared").length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="nq-serif text-2xl font-black text-[var(--color-ink)]">🔍 রিভিউ — সন্দেহ-স্কোর ও বিজয়ীদের যাচাই</h2>
          <p className="text-sm text-[var(--color-text)]/70">ফলাফল প্রকাশ বা সনদ দেওয়ার আগে এখানে দেখে নিন। এটা প্রমাণ নয়, শুধু ‘রিভিউ করুন’ সংকেত — সিদ্ধান্ত আপনার।</p>
        </div>
        <div className="flex gap-2">
          <QuizSelect call={call} value={quizId} onChange={setQuizId} />
          <Btn tone="ghost" onClick={load} disabled={!quizId}>↻ আবার বিশ্লেষণ</Btn>
        </div>
      </div>

      <button onClick={() => setHelp((v) => !v)} className="mt-2 text-xs font-bold text-[var(--color-bluepen)] underline">
        {help ? "▲ বন্ধ করুন" : "▼ ঝুঁকি % কীভাবে হিসাব হয়?"}
      </button>
      {help && data && (
        <div className="mt-2 rounded-xl border-2 border-[var(--color-ink)]/20 bg-white p-3 text-xs leading-relaxed">
          <p>ছয়টি সংকেতকে ওজন দিয়ে যোগ করা হয়: {SIGNALS.map(([k, l]) => `${l} ${bn(data.weights[k])}%`).join(" · ")}। যে সংকেতের তথ্য নেই (যেমন পুরনো ক্লায়েন্ট) তা বাদ যায়। সবচেয়ে জোরালো কোনো একটি সংকেত থাকলে (যেমন একই ভুল উত্তর বারবার) স্কোর রিভিউ-স্তরে তোলা হয়। ≥{bn(data.thresholds.high)}% = উচ্চ ঝুঁকি, ≥{bn(data.thresholds.mid)}% = মাঝারি।</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {SIGNALS.map(([k, l, tip]) => (
              <li key={k}><b>{l}:</b> {tip}</li>
            ))}
          </ul>
          <p className="mt-2 text-[var(--color-redpen)]"><b>ভুল সংকেত (ফলস পজিটিভ) হতে পারে:</b> ধীর ইন্টারনেট, ফোনে না-ছুঁয়ে পড়ার অভ্যাস, সত্যিই মেধাবী শিক্ষার্থী, একই মডেলের ফোন বা এক ওয়াইফাই। তাই অটো-বাতিল নেই — কারণগুলো পড়ে, সময়-রেখা দেখে, তারপর সিদ্ধান্ত নিন। ওয়েব ব্রাউজার থেকে দ্বিতীয় ডিভাইসের ব্যবহার সরাসরি ধরা যায় না; এটা আচরণের ধরন থেকে অনুমান।</p>
        </div>
      )}

      {!quizId && <p className="mt-6 text-sm text-[var(--color-text)]/70">উপরে একটি কুইজ বেছে নিন।</p>}
      {quizId && !data && !error && <Loader label="বিশ্লেষণ চলছে (জমা-হওয়া সব পরীক্ষার তথ্য মিলিয়ে দেখা হচ্ছে)…" />}
      {error && <div className="mt-4"><Msg msg={{ type: "err", text: error }} /></div>}
      {msg && <div className="mt-3"><Msg msg={msg} /></div>}

      {data && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              ["জমা-হওয়া পরীক্ষা", data.summary.total, "bg-white"],
              ["উচ্চ ঝুঁকি", data.summary.high, "bg-[var(--color-redpen)]/10"],
              ["মাঝারি", data.summary.mid, "bg-[var(--color-marigold)]/20"],
              ["নম্বর কাটা হয়েছে", data.summary.penalized, "bg-white"],
              ["যাচাই সম্পন্ন", data.summary.cleared, "bg-[var(--color-greenpen)]/10"],
            ].map(([k, v, bg]) => (
              <div key={k} className={`rounded-xl border-2 border-[var(--color-ink)]/15 p-3 text-center ${bg}`}>
                <p className="font-display text-2xl font-extrabold text-[var(--color-ink)]">{bn(v)}</p>
                <p className="text-xs font-semibold text-[var(--color-text)]/70">{k}</p>
              </div>
            ))}
          </div>
          {data.meta.noTele > 0 && <p className="mt-2 text-xs text-[var(--color-marigold-dark)]">⚠ {bn(data.meta.noTele)} জনের প্রশ্নভিত্তিক টেলিমেট্রি নেই (পরীক্ষা পুরনো সংস্করণে হয়েছিল) — তাদের সময়-সংক্রান্ত সংকেত অনুমানভিত্তিক বা বাদ।</p>}
          {!data.meta.fitReady && <p className="mt-1 text-xs text-[var(--color-marigold-dark)]">ℹ কঠিন-সহজ অসঙ্গতি বের করতে কমপক্ষে ১০ জনের জমা লাগে — এখনো যথেষ্ট নয়।</p>}

          <div className="mt-4 flex gap-1.5 border-b-2 border-[var(--color-ink)]/15 pb-2">
            {[["list", "📋 সন্দেহ-তালিকা"], ["win", "🏆 বিজয়ীদের যাচাই"], ["alerts", `🚨 সতর্কতা (${bn(data.alerts.pairs.length + data.alerts.devices.length)})`]].map(([k, l]) => (
              <button key={k} onClick={() => setSub(k)} className={`rounded-lg px-3.5 py-1.5 font-display text-sm font-bold ${sub === k ? "bg-[var(--color-ink)] text-white" : "bg-white text-[var(--color-ink)] border border-[var(--color-ink)]/20"}`}>
                {l}
              </button>
            ))}
          </div>

          {sub === "list" && (
            <div className="mt-3">
              <div className="flex flex-wrap items-center gap-2">
                <select className="input !w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
                  <option value="risky">মাঝারি + উচ্চ ঝুঁকি</option>
                  <option value="high">শুধু উচ্চ ঝুঁকি</option>
                  <option value="flagged">সন্দেহজনক চিহ্নিত</option>
                  <option value="penalty">নম্বর-কাটা হয়েছে</option>
                  <option value="all">সবাই</option>
                </select>
                <input className="input !w-56" placeholder="নাম/মোবাইল/প্রতিষ্ঠান খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
                <span className="text-xs text-[var(--color-text)]/60">{bn(shown.length)} জন দেখানো হচ্ছে</span>
              </div>
              <div className="mt-3 space-y-3">
                {shown.slice(0, 100).map((r) => (
                  <RowCard key={r.id} r={r} rank onTimeline={setTimeline} onDetail={openDetail} onPenalty={setPenalty} onMark={mark} />
                ))}
                {shown.length === 0 && <p className="rounded-xl bg-white p-6 text-center text-sm text-[var(--color-text)]/70">এই ফিল্টারে কেউ নেই।</p>}
                {shown.length > 100 && <p className="text-center text-xs">প্রথম ১০০ জন দেখানো হলো — ফিল্টার/সার্চ ব্যবহার করুন।</p>}
              </div>
            </div>
          )}

          {sub === "win" && (
            <div className="mt-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm font-semibold">
                  শীর্ষ
                  <select className="input !w-auto" value={topN} onChange={(e) => setTopN(+e.target.value)}>
                    {[3, 5, 10, 15, 20, 30].map((n) => (
                      <option key={n} value={n}>{bn(n)} জন</option>
                    ))}
                  </select>
                </label>
                <Badge tone={winnersCleared === winners.length && winners.length ? "green" : "gold"}>যাচাই সম্পন্ন: {bn(winnersCleared)}/{bn(winners.length)}</Badge>
                {data.quiz.certWinners > 0 && <Badge tone="blue">সনদ-বিজয়ী সংখ্যা: {bn(data.quiz.certWinners)}</Badge>}
              </div>
              <p className="mt-2 text-xs text-[var(--color-text)]/70">ফলাফল ও সনদ প্রকাশের আগে প্রত্যেকের ঝুঁকি, সময়-রেখা ও ঘটনা দেখে ‘ঠিক আছে’ চিহ্নিত করুন। নম্বর কাটলে নিচের তালিকা ও র‍্যাংক নিজে বদলে যায় (‘↻ আবার বিশ্লেষণ’ চাপুন)।</p>
              {winners.some((w) => w.level !== "low") && (
                <p className="mt-2 rounded-lg bg-[var(--color-redpen)]/10 px-3 py-2 text-sm font-semibold text-[var(--color-redpen)]">⚠ শীর্ষ {bn(topN)} জনের মধ্যে {bn(winners.filter((w) => w.level !== "low").length)} জনের ঝুঁকি মাঝারি/উচ্চ — প্রকাশের আগে অবশ্যই দেখুন।</p>
              )}
              <div className="mt-3 space-y-3">
                {winners.map((r) => (
                  <RowCard key={r.id} r={r} rank onTimeline={setTimeline} onDetail={openDetail} onPenalty={setPenalty} onMark={mark} />
                ))}
              </div>
            </div>
          )}

          {sub === "alerts" && (
            <div className="mt-3 space-y-4">
              <section className="rounded-xl border-2 border-[var(--color-ink)]/15 bg-white p-3">
                <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">একই ভুল উত্তর দেওয়া জুটি</h3>
                <p className="text-xs text-[var(--color-text)]/65">কাকতালে মিলে যাওয়ার সম্ভাবনা বাদ দিয়ে হিসাব। একই প্রশ্নে একই ভুল অপশন বারবার বাছা ও কাছাকাছি সময়ে জমা দেওয়া সন্দেহজনক।</p>
                {data.alerts.pairs.length === 0 ? (
                  <p className="mt-2 text-sm">কোনো অস্বাভাবিক জুটি পাওয়া যায়নি ✓</p>
                ) : (
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead><tr className="text-xs text-[var(--color-text)]/65"><th className="py-1">একজন</th><th>অন্যজন</th><th>একই ভুল</th><th>উভয়ে ভুল</th><th>জমার ব্যবধান</th><th>শক্তি</th></tr></thead>
                      <tbody>
                        {data.alerts.pairs.map((p, i) => (
                          <tr key={i} className="border-t border-[var(--color-paper-line)]">
                            <td className="py-1 font-semibold">{p.a}</td><td className="font-semibold">{p.b}</td>
                            <td>{bn(p.identicalWrong)}/{bn(p.common)}</td><td>{bn(p.bothWrong)}</td>
                            <td>{bn(p.timeDiffSec)} সে.</td>
                            <td><Badge tone={p.strength >= 0.7 ? "red" : p.strength >= 0.4 ? "gold" : "gray"}>{bn(Math.round(p.strength * 100))}%</Badge></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="rounded-xl border-2 border-[var(--color-ink)]/15 bg-white p-3">
                <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">একসাথে/একই ডিভাইস থেকে পরীক্ষা</h3>
                <p className="text-xs text-[var(--color-text)]/65">একই ডিভাইস-পরিচিতি (ব্রাউজার/স্ক্রিন/ফোন-মডেলের হ্যাশ) বা একই নেটওয়ার্ক। একই মডেলের ফোন বা এক ওয়াইফাইতে ভুল সংকেত আসতে পারে।</p>
                {data.alerts.devices.length === 0 && data.alerts.ips.length === 0 ? (
                  <p className="mt-2 text-sm">কোনো মিল পাওয়া যায়নি ✓</p>
                ) : (
                  <ul className="mt-2 space-y-1 text-sm">
                    {data.alerts.devices.map((g, i) => (
                      <li key={`d${i}`}><Badge tone="red">একই ডিভাইস</Badge> <b>{g.names.join(", ")}</b></li>
                    ))}
                    {data.alerts.ips.map((g, i) => (
                      <li key={`i${i}`}><Badge tone="gold">একই নেটওয়ার্ক · {bn(g.count)} জন</Badge> {g.names.join(", ")}{g.count > g.names.length ? " …" : ""}</li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </>
      )}

      {timeline && <TimelineModal row={timeline} call={call} onClose={() => setTimeline(null)} />}
      {detail && <AttemptDetail detail={detail} onClose={() => setDetail(null)} />}
      {penalty && (
        <PenaltyModal
          row={penalty}
          total={total}
          call={call}
          onClose={() => setPenalty(null)}
          onDone={(r) => {
            setPenalty(null);
            setMsg({ type: "ok", text: `${r.name}: নম্বর ${bn(r.before)} → ${bn(r.score)}${r.penalty > 0 ? ` (−${bn(r.penalty)})` : " (কর্তন ফেরত)"}। র‍্যাংক হালনাগাদ হচ্ছে…` });
            load();
          }}
        />
      )}
    </div>
  );
}
