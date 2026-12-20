import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { bn, fmtDateTime, isoToLocalInput, localInputToIso } from "../../lib/format";
import { Badge, Btn, Field, Msg } from "./ui";
import { QuizSelect } from "./MonitorTab";
import Loader from "../../components/Loader";

const VSTATE = { pending: ["ভাইভার অপেক্ষায়", "gold"], done: ["ভাইভা সম্পন্ন", "green"], absent: ["অনুপস্থিত — পরীক্ষা বাতিল", "red"] };

/** 01712345678 → https://wa.me/8801712345678?text=... */
function waLink(number, text) {
  const d = String(number || "").replace(/[^0-9]/g, "");
  if (!/^01[0-9]{9}$/.test(d)) return "";
  return `https://wa.me/88${d}?text=${encodeURIComponent(text)}`;
}

function waText(r, quiz) {
  const why = r.status === "cancelled" ? "সন্দেহজনক কার্যকলাপের কারণে আপনার পরীক্ষা বাতিল করা হয়েছে" : "নিয়ম ভঙ্গের কারণে আপনার পরীক্ষা স্বয়ংক্রিয়ভাবে জমা (সাসপেন্ড) হয়েছে";
  return [
    `আসসালামু আলাইকুম ${r.name},`,
    `‘${quiz.title}’ কুইজে ${why}। তাই আপনার ভাইভা নেওয়া হবে।`,
    r.slotAt ? `⏰ সময়: ${fmtDateTime(r.slotAt)} (বাংলাদেশ সময়)` : "",
    `🔗 Google Meet: ${r.slotLink || quiz.vivaLink}`,
    quiz.vivaNote || "",
    "নির্ধারিত সময়ে এই লিংকে যুক্ত না হলে আপনার পরীক্ষা বাতিল বলে গণ্য হবে।",
    "— অগ্রদূত",
  ].filter(Boolean).join("\n");
}

function VivaRow({ r, quiz, slots, call, onChanged, setMsg }) {
  const total = r.total;
  const [score, setScore] = useState(r.vivaScore ?? "");
  const [note, setNote] = useState(r.vivaNote || "");
  const [busy, setBusy] = useState(false);
  const [waOpened, setWaOpened] = useState(false);
  const waNumber = r.whatsapp || r.phone;
  const canWa = r.viva === "pending" && (!slots.length || r.slotId);
  const wa = canWa ? waLink(waNumber, waText(r, quiz)) : "";

  async function mark(vivaStatus) {
    if (vivaStatus === "done" && (score === "" || isNaN(+score))) return setMsg({ type: "err", text: `${r.name}: ভাইভার নম্বর লিখুন।` });
    setBusy(true);
    const res = await call((t) => api.adminVivaMark(t, { attemptId: r.id, vivaStatus, vivaScore: score === "" ? 0 : +score, vivaNote: note }));
    setBusy(false);
    if (res.ok) {
      setMsg({ type: "ok", text: vivaStatus === "done" ? `${r.name}: ভাইভার নম্বর ${bn(res.data.score)} — মূল ফলাফল-তালিকায় যুক্ত হয়েছে (নামের পাশে ‘ভাইভা’)।` : vivaStatus === "absent" ? `${r.name}: অনুপস্থিত — পরীক্ষা বাতিল, ফলাফল-তালিকায় থাকবে না।` : `${r.name}: আবার ‘অপেক্ষায়’ করা হয়েছে।` });
      onChanged();
    } else setMsg({ type: "err", text: res.message });
  }

  async function mail() {
    setBusy(true);
    const res = await call((t) => api.adminVivaMail(t, { quizId: quiz.id, attemptIds: [r.id] }));
    setBusy(false);
    setMsg(res.ok ? (res.data.sent ? { type: "ok", text: `${r.name}-এর কাছে ভাইভার মেইল গেছে।` } : { type: "err", text: `${r.name}: মেইল যায়নি (স্লট বরাদ্দ নেই, ইমেইল কোটা বা ঠিকানা দেখুন)।` }) : { type: "err", text: res.message });
    onChanged();
  }

  async function move(slotId) {
    setBusy(true);
    const res = await call((t) => api.adminVivaAssign(t, { attemptId: r.id, slotId }));
    setBusy(false);
    if (res.ok) {
      setMsg({ type: "ok", text: `${r.name}: স্লট বদলানো হয়েছে — নতুন মেইল পাঠাতে ‘✉ মেইল পাঠান’ চাপুন।` });
      onChanged();
    } else setMsg({ type: "err", text: res.message });
  }

  const [label, tone] = VSTATE[r.viva] || VSTATE.pending;
  return (
    <div className={`rounded-xl border-2 bg-white p-3 ${r.viva === "pending" ? "border-[var(--color-marigold)]/70" : "border-[var(--color-paper-line)]"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-base font-extrabold text-[var(--color-ink)]">
            {r.name} {r.viva === "done" && <span className="text-sm text-[var(--color-redpen)]">(ভাইভা)</span>}
          </p>
          <p className="text-xs text-[var(--color-text)]/70">{r.nameEn && `${r.nameEn} · `}{r.className} · {r.institution}</p>
          <p className="text-xs text-[var(--color-text)]/70">
            {r.phone}{r.whatsapp && r.whatsapp !== r.phone ? ` · WA: ${r.whatsapp}` : ""} · {r.email}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-1.5">
          <Badge tone={r.status === "cancelled" ? "red" : "gold"}>{r.statusLabel}</Badge>
          <Badge tone={tone}>{label}</Badge>
          <Badge tone={r.mailedAt ? "green" : "gray"}>{r.mailedAt ? "✉ মেইল গেছে" : "✉ মেইল যায়নি"}</Badge>
        </div>
      </div>
      <p className="mt-1 text-xs text-[var(--color-text)]/75">
        {r.reason ? `কারণ: ${r.reason} · ` : ""}ট্যাব-বদল {bn(r.tabs)}{r.examScore !== null ? ` · পরীক্ষার নম্বর (অটো-জমা পর্যন্ত) ${bn(r.examScore)}` : ""}
      </p>
      {slots.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold">স্লট:</span>
          <select className="input !w-auto !py-1 text-xs" value={r.slotId} disabled={busy} onChange={(e) => move(e.target.value)}>
            <option value="">— বরাদ্দ নেই (অপেক্ষায়) —</option>
            {slots.map((s, i) => (
              <option key={s.id} value={s.id} disabled={s.used >= s.cap && s.id !== r.slotId}>
                স্লট {bn(i + 1)} · {fmtDateTime(s.at)} ({bn(s.used)}/{bn(s.cap)}){s.used >= s.cap && s.id !== r.slotId ? " — পূর্ণ" : ""}
              </option>
            ))}
          </select>
          {!r.slotId && <Badge tone="red">স্লট বরাদ্দ নেই</Badge>}
        </div>
      )}
      <div className="mt-2 grid gap-2 sm:grid-cols-[8rem_1fr]">
        <label className="block">
          <span className="mb-0.5 block text-[0.7rem] font-semibold">ভাইভার নম্বর (০–{bn(total)})</span>
          <input type="number" min="0" max={total} step="0.25" className="input !py-1.5" value={score} onChange={(e) => setScore(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-0.5 block text-[0.7rem] font-semibold">মন্তব্য (শুধু অ্যাডমিন দেখবে)</span>
          <input className="input !py-1.5" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </label>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Btn tone="green" disabled={busy} onClick={() => mark("done")}>✓ নম্বর সংরক্ষণ (ভাইভা সম্পন্ন)</Btn>
        <Btn tone="red" disabled={busy} onClick={() => mark("absent")}>অনুপস্থিত</Btn>
        {r.viva !== "pending" && <Btn tone="ghost" disabled={busy} onClick={() => mark("pending")}>↺ অপেক্ষায় ফেরান</Btn>}
        {quiz.vivaLink && r.viva === "pending" && (!slots.length || r.slotId) && <Btn tone="ghost" disabled={busy} onClick={mail}>{r.mailedAt ? "✉ আবার মেইল" : "✉ মেইল পাঠান"}</Btn>}
        {canWa && (
          wa ? (
            <a href={wa} target="_blank" rel="noopener noreferrer" onClick={() => setWaOpened(true)} className="inline-flex items-center gap-1 rounded-lg bg-[#25D366] px-3 py-1.5 text-sm font-bold text-white" title={`${r.whatsapp ? "WhatsApp নম্বর" : "মোবাইল নম্বর"}: ${waNumber}`}>
              💬 WhatsApp{waOpened ? " ✓" : ""}
            </a>
          ) : (
            <Badge tone="gray">WhatsApp: সঠিক নম্বর নেই</Badge>
          )
        )}
      </div>
      {canWa && wa && <p className="mt-1 text-[0.65rem] text-[var(--color-text)]/55">WhatsApp বাটনে বার্তা তৈরি অবস্থায় খুলবে ({r.whatsapp ? "শিক্ষার্থীর WhatsApp নম্বরে" : "মোবাইল নম্বরে — WhatsApp নম্বর দেওয়া নেই"}); আপনি ‘Send’ চাপবেন।</p>}
    </div>
  );
}

/** দেওয়া ‘datetime-local’ (বাংলাদেশের দেয়ালঘড়ির সময়) থেকে সমান ব্যবধানে স্লট; অঙ্ক সরাসরি স্ট্রিংয়ে যোগ হয় (ব্রাউজারের টাইমজোন গুলায় না) */
function autoSlots(start, count, gapMin, cap) {
  const base = new Date(`${start}:00Z`).getTime();
  if (!start || isNaN(base) || count < 1) return [];
  return Array.from({ length: Math.min(60, count) }, (_, i) => ({ id: "", atLocal: new Date(base + i * gapMin * 60000).toISOString().slice(0, 16), cap, link: "" }));
}

/** স্লটভিত্তিক সারাংশ: কোন স্লটে কতজন ও কে কে আছে; সব ভরে গেলে কে কে বাকি ও কতজন বাকি */
function SlotBoard({ slots, rows }) {
  const free = slots.reduce((s, x) => s + Math.max(0, x.cap - x.used), 0);
  const left = rows.filter((r) => !r.slotId).sort((a, b) => a.caseAt - b.caseAt);
  const mark = (r) => (r.viva === "done" ? " ✓" : r.viva === "absent" ? " ✗" : "");
  return (
    <section className="mt-4 rounded-2xl border-2 border-[var(--color-ink)]/20 bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">📋 স্লট-তালিকা</h3>
        <Badge tone="blue">মোট স্লট {bn(slots.length)}টি</Badge>
        <Badge tone={free ? "green" : "red"}>{free ? `খালি জায়গা ${bn(free)}টি` : "সব স্লট পূর্ণ"}</Badge>
        <Badge tone={left.length ? "red" : "green"}>স্লট-ছাড়া (বাকি) {bn(left.length)} জন</Badge>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {slots.map((s, i) => {
          const inSlot = rows.filter((r) => r.slotId === s.id).sort((a, b) => a.caseAt - b.caseAt);
          const full = s.used >= s.cap;
          return (
            <div key={s.id} className={`rounded-xl border-2 p-2.5 ${full ? "border-[var(--color-redpen)]/50 bg-[var(--color-redpen)]/5" : "border-[var(--color-greenpen)]/40 bg-[var(--color-greenpen)]/5"}`}>
              <p className="flex flex-wrap items-center justify-between gap-1 text-sm font-bold text-[var(--color-ink)]">
                <span>স্লট {bn(i + 1)} · {fmtDateTime(s.at)}</span>
                <span className={full ? "text-[var(--color-redpen)]" : "text-[var(--color-greenpen)]"}>{bn(s.used)}/{bn(s.cap)} {full ? "· পূর্ণ" : `· খালি ${bn(s.cap - s.used)}`}</span>
              </p>
              {inSlot.length ? (
                <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 text-xs">
                  {inSlot.map((r) => (
                    <li key={r.id}><b>{r.name}</b>{mark(r)} <span className="text-[var(--color-text)]/60">· {r.className} · {r.institution}</span></li>
                  ))}
                </ol>
              ) : (
                <p className="mt-1 text-xs text-[var(--color-text)]/55">এখনো কেউ নেই।</p>
              )}
            </div>
          );
        })}
      </div>
      {left.length > 0 && (
        <div className="mt-3 rounded-xl border-2 border-[var(--color-redpen)] bg-[var(--color-redpen)]/8 p-3">
          <p className="font-display text-sm font-extrabold text-[var(--color-redpen)]">
            {free === 0 ? "⚠ সব স্লট পূর্ণ — " : ""}স্লট পায়নি: {bn(left.length)} জন{free === 0 ? " (আরও স্লট যোগ করুন বা ধারণক্ষমতা বাড়ান)" : ""}
          </p>
          <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 text-xs">
            {left.map((r) => (
              <li key={r.id}><b>{r.name}</b> <span className="text-[var(--color-text)]/60">· {r.className} · {r.institution} · {r.statusLabel}</span></li>
            ))}
          </ol>
        </div>
      )}
      <p className="mt-2 text-[0.7rem] text-[var(--color-text)]/55">✓ = ভাইভা সম্পন্ন, ✗ = অনুপস্থিত। তালিকা বাতিল/অটো-জমার ঘটনার ক্রমে সাজানো।</p>
    </section>
  );
}

export default function VivaTab({ call }) {
  const [quizId, setQuizId] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [cfg, setCfg] = useState({ vivaLink: "", vivaNote: "" });
  const [slots, setSlots] = useState([]);
  const [gen, setGen] = useState({ start: "", count: 4, gap: 30, cap: 10 });
  const [msg, setMsg] = useState(null);
  const [filter, setFilter] = useState("pending");
  const [slotFilter, setSlotFilter] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!quizId) return;
    const res = await call((t) => api.adminVivaList(t, quizId));
    if (res.ok) {
      setData(res.data);
      setCfg({ vivaLink: res.data.quiz.vivaLink || "", vivaNote: res.data.quiz.vivaNote || "" });
      setSlots((res.data.slots || []).map((s) => ({ id: s.id, atLocal: isoToLocalInput(s.at), cap: s.cap, link: s.link || "" })));
      setError("");
    } else setError(res.message || "তালিকা আনা যায়নি");
  }, [call, quizId]);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  async function saveSetup() {
    for (let i = 0; i < slots.length; i++) {
      if (!slots[i].atLocal) return setMsg({ type: "err", text: `স্লট ${bn(i + 1)}: তারিখ-সময় দিন।` });
      if (!(+slots[i].cap >= 1)) return setMsg({ type: "err", text: `স্লট ${bn(i + 1)}: কতজন থাকবে (১ বা বেশি) দিন।` });
    }
    setBusy(true);
    const res = await call((t) =>
      api.adminVivaSetup(t, {
        quizId,
        vivaLink: cfg.vivaLink.trim(),
        vivaAt: "",
        vivaNote: cfg.vivaNote,
        slots: slots.map((s) => ({ id: s.id, at: localInputToIso(s.atLocal), cap: +s.cap, link: (s.link || "").trim() })),
      })
    );
    setBusy(false);
    if (res.ok) {
      setMsg({ type: "ok", text: res.data.linkSet ? `ভাইভার ব্যবস্থা সংরক্ষিত।${res.data.assigned ? ` ${bn(res.data.assigned)} জন স্লটে বসেছে।` : ""} বাতিল/অটো-জমা হলে ঘটনার ক্রমে প্রথম স্লট থেকে ভরবে; ভরলে পরের স্লট।` : "ভাইভার লিংক মুছে ফেলা হয়েছে।" });
      load();
    } else setMsg({ type: "err", text: res.message });
  }

  async function mailAll() {
    setBusy(true);
    let sent = 0, failed = 0, remaining = 1;
    while (remaining > 0) {
      const res = await call((t) => api.adminVivaMail(t, { quizId }));
      if (!res.ok) { setMsg({ type: "err", text: res.message }); break; }
      sent += res.data.sent;
      failed += res.data.failed;
      remaining = res.data.sent + res.data.failed === 0 ? 0 : res.data.remaining;
      setMsg({ type: "ok", text: `মেইল পাঠানো হচ্ছে… ${bn(sent)} জন সম্পন্ন${remaining ? `, বাকি ${bn(remaining)}` : ""}` });
    }
    setBusy(false);
    setMsg({ type: failed ? "err" : "ok", text: `ভাইভার মেইল: ${bn(sent)} জনকে গেছে${failed ? `, ${bn(failed)} জনের যায়নি (ইমেইল কোটা শেষ হলে পরে আবার চাপুন)` : ""}।` });
    load();
  }

  const q = data && data.quiz;
  const dataSlots = (data && data.slots) || [];
  const shown = data ? data.rows.filter((r) => (filter === "all" ? true : r.viva === filter) && (!slotFilter || (slotFilter === "none" ? !r.slotId : r.slotId === slotFilter))) : [];
  const totalCap = slots.reduce((s, x) => s + (+x.cap || 0), 0);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="nq-serif text-2xl font-black text-[var(--color-ink)]">🎤 ভাইভা — বাতিল ও অটো-জমা হওয়াদের জন্য</h2>
          <p className="text-sm text-[var(--color-text)]/70">যারা বাতিল হয়েছে বা নিয়ম ভঙ্গে অটো-জমা (সাসপেন্ড) হয়েছে, তারা ভাইভা দিয়ে নম্বর পেলে মূল ফলাফলে নামের পাশে ‘(ভাইভা)’ সহ যুক্ত হবে; না এলে পরীক্ষা বাতিল।</p>
        </div>
        <QuizSelect call={call} value={quizId} onChange={setQuizId} />
      </div>

      {!quizId && <p className="mt-6 text-sm">উপরে একটি কুইজ বেছে নিন।</p>}
      {quizId && !data && !error && <Loader />}
      {error && <div className="mt-4"><Msg msg={{ type: "err", text: error }} /></div>}

      {data && (
        <>
          <section className="mt-4 rounded-2xl border-2 border-[var(--color-ink)]/25 bg-white p-4">
            <h3 className="font-display text-base font-extrabold text-[var(--color-ink)]">ভাইভার ব্যবস্থা (আগে থেকে ঠিক করে রাখুন)</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Google Meet লিংক (সব স্লটের জন্য)" hint="https://meet.google.com/... — লিংক সংরক্ষণ থাকলেই বাতিল/অটো-জমা হওয়াদের মেইল যায়। কোনো স্লটে আলাদা লিংক চাইলে নিচে সেই স্লটে দিন।">
                <input className="input" value={cfg.vivaLink} onChange={(e) => setCfg({ ...cfg, vivaLink: e.target.value })} placeholder="https://meet.google.com/abc-defg-hij" />
              </Field>
              <Field label="অতিরিক্ত নির্দেশনা (মেইল ও পোর্টালে, ঐচ্ছিক)">
                <input className="input" value={cfg.vivaNote} onChange={(e) => setCfg({ ...cfg, vivaNote: e.target.value })} maxLength={300} placeholder="যেমনঃ ক্যামেরা চালু রাখুন, আইডি কার্ড সাথে রাখুন" />
              </Field>
            </div>

            <div className="mt-4 rounded-xl border-2 border-dashed border-[var(--color-ink)]/25 p-3">
              <p className="font-display text-sm font-extrabold text-[var(--color-ink)]">⏱ ভাইভার স্লট (সময়ের ভাগ)</p>
              <p className="text-xs text-[var(--color-text)]/65">যত খুশি স্লট দিন, প্রতিটিতে কতজন থাকবে লিখুন। যারা আগে বাতিল/অটো-জমা হবে তারা প্রথম স্লটে, ভরে গেলে পরের স্লটে বসবে। স্লট না দিলে সবার জন্য একই লিংকে একসাথে (ভাইভার সময় ছাড়া)।</p>

              <div className="mt-2 grid items-end gap-2 sm:grid-cols-5">
                <label className="block text-[0.7rem] font-semibold sm:col-span-2">প্রথম স্লটের সময়
                  <input type="datetime-local" className="input !py-1.5" value={gen.start} onChange={(e) => setGen({ ...gen, start: e.target.value })} />
                </label>
                <label className="block text-[0.7rem] font-semibold">স্লট সংখ্যা
                  <input type="number" min="1" max="60" className="input !py-1.5" value={gen.count} onChange={(e) => setGen({ ...gen, count: +e.target.value })} />
                </label>
                <label className="block text-[0.7rem] font-semibold">ব্যবধান (মিনিট)
                  <input type="number" min="5" className="input !py-1.5" value={gen.gap} onChange={(e) => setGen({ ...gen, gap: +e.target.value })} />
                </label>
                <label className="block text-[0.7rem] font-semibold">প্রতি স্লটে জন
                  <input type="number" min="1" className="input !py-1.5" value={gen.cap} onChange={(e) => setGen({ ...gen, cap: +e.target.value })} />
                </label>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Btn tone="gold" disabled={!gen.start} onClick={() => setSlots(autoSlots(gen.start, gen.count, gen.gap, gen.cap).map((s, i) => ({ ...s, id: slots[i] ? slots[i].id : "" })))}>⚙ এই হিসাবে স্লট বানান (বর্তমান তালিকা বদলাবে)</Btn>
                <Btn tone="ghost" onClick={() => setSlots([...slots, { id: "", atLocal: "", cap: 10, link: "" }])}>+ একটি স্লট যোগ করুন</Btn>
              </div>

              <div className="mt-3 space-y-2">
                {slots.map((s, i) => {
                  const live = dataSlots.find((d) => d.id === s.id);
                  return (
                    <div key={i} className="grid items-end gap-2 rounded-lg bg-[var(--color-paper)] p-2 sm:grid-cols-[2rem_1fr_6rem_1fr_auto]">
                      <span className="pb-2 font-display font-extrabold text-[var(--color-ink)]">{bn(i + 1)}.</span>
                      <label className="block text-[0.65rem] font-semibold">সময়
                        <input type="datetime-local" className="input !py-1.5" value={s.atLocal} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, atLocal: e.target.value } : x)))} />
                      </label>
                      <label className="block text-[0.65rem] font-semibold">কতজন
                        <input type="number" min="1" className="input !py-1.5" value={s.cap} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, cap: e.target.value } : x)))} />
                      </label>
                      <label className="block text-[0.65rem] font-semibold">আলাদা Meet লিংক (ঐচ্ছিক)
                        <input className="input !py-1.5" value={s.link} placeholder="ফাঁকা = ওপরের লিংক" onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, link: e.target.value } : x)))} />
                      </label>
                      <div className="flex items-center gap-2 pb-1">
                        {live && <Badge tone={live.used >= live.cap ? "red" : "green"}>{bn(live.used)}/{bn(live.cap)}</Badge>}
                        <button type="button" onClick={() => setSlots(slots.filter((_, j) => j !== i))} className="rounded-lg border border-[var(--color-redpen)]/50 px-2 py-1 text-xs font-bold text-[var(--color-redpen)]">মুছুন</button>
                      </div>
                    </div>
                  );
                })}
                {slots.length === 0 && <p className="text-xs text-[var(--color-text)]/60">কোনো স্লট নেই — সবাই একই সময়/লিংকে। উপরের জেনারেটর বা ‘+ স্লট’ দিয়ে ভাগ করুন।</p>}
              </div>
              {slots.length > 0 && <p className="mt-2 text-xs font-semibold">মোট ধারণক্ষমতা: {bn(totalCap)} জন ({bn(slots.length)}টি স্লট)।{data.summary.total > totalCap ? ` ⚠ বর্তমান ভাইভা-তালিকা ${bn(data.summary.total)} জন — আরও স্লট দরকার।` : ""}</p>}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Btn tone="red" disabled={busy} onClick={saveSetup}>সংরক্ষণ করুন</Btn>
              {q.vivaLink ? <Badge tone="green">✓ লিংক সেট আছে — বাতিল/অটো-জমায় মেইল যাবে (অটো-জমাদের মেইল প্রতি ৫ মিনিটে)</Badge> : <Badge tone="gold">লিংক নেই — এই কুইজে অটো-জমারা আগের মতোই ফলাফলে গণ্য; লিংক দিলে ভাইভা-ধারা চালু</Badge>}
            </div>
            <p className="mt-1 text-[0.7rem] text-[var(--color-text)]/55">স্লটের সময় বা লিংক বদলালে/স্লট ছোট করলে প্রভাবিতদের নতুন মেইল পাঠাতে হবে (নিচে ‘মেইল-না-যাওয়া’ বাটন)।</p>
          </section>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge tone="gray">মোট {bn(data.summary.total)}</Badge>
            <Badge tone="gold">অপেক্ষায় {bn(data.summary.pending)}</Badge>
            <Badge tone="green">সম্পন্ন {bn(data.summary.done)}</Badge>
            <Badge tone="red">অনুপস্থিত {bn(data.summary.absent)}</Badge>
            {data.summary.noSlot > 0 && <Badge tone="red">স্লট বাকি {bn(data.summary.noSlot)}</Badge>}
            {q.vivaLink && data.summary.notMailed > 0 && (
              <Btn tone="gold" disabled={busy} onClick={mailAll}>✉ মেইল-না-যাওয়া {bn(data.summary.notMailed)} জনকে পাঠান</Btn>
            )}
          </div>
          {dataSlots.length > 0 && <SlotBoard slots={dataSlots} rows={data.rows} />}
          <div className="mt-2 flex flex-wrap gap-2">
            <select className="input !w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="pending">অপেক্ষায়</option>
              <option value="done">সম্পন্ন</option>
              <option value="absent">অনুপস্থিত</option>
              <option value="all">সবাই</option>
            </select>
            {dataSlots.length > 0 && (
              <select className="input !w-auto" value={slotFilter} onChange={(e) => setSlotFilter(e.target.value)}>
                <option value="">সব স্লট</option>
                {dataSlots.map((s, i) => (
                  <option key={s.id} value={s.id}>স্লট {bn(i + 1)} · {fmtDateTime(s.at)} ({bn(s.used)}/{bn(s.cap)})</option>
                ))}
                <option value="none">স্লট বরাদ্দ নেই</option>
              </select>
            )}
          </div>
          {msg && <div className="mt-3"><Msg msg={msg} /></div>}
          {q.resultPublished && <p className="mt-2 rounded-lg bg-[var(--color-marigold)]/20 px-3 py-2 text-xs text-[var(--color-marigold-dark)]">⚠ ফলাফল আগেই প্রকাশিত হয়ে গেছে। ভাইভার নম্বর দিলে র‍্যাংক বদলাতে পারে — প্রয়োজনে ‘ফলাফল’ ট্যাব থেকে আবার ইমেইল পাঠান।</p>}

          <div className="mt-3 space-y-3">
            {shown.map((r) => (
              <VivaRow key={r.id + r.viva + (r.vivaScore ?? "") + r.slotId} r={r} quiz={q} slots={dataSlots} call={call} onChanged={load} setMsg={setMsg} />
            ))}
            {shown.length === 0 && <p className="rounded-xl bg-white p-6 text-center text-sm text-[var(--color-text)]/70">এই তালিকায় কেউ নেই।</p>}
          </div>
        </>
      )}
    </div>
  );
}
