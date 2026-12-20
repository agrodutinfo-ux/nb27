import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { bn, fmtDateTime } from "../../lib/format";
import { csvText, downloadCsv } from "../../lib/printPdf";
import { Badge, Btn, Msg } from "./ui";
import { QuizSelect } from "./MonitorTab";
import Loader from "../../components/Loader";

const TEMPLATE = [
  { type: "mcq", text: "পরীক্ষার প্রশ্নগুলো কেমন ছিল?", options: ["খুব সহজ", "সহজ", "মাঝারি", "কঠিন", "খুব কঠিন"], required: true },
  { type: "mcq", text: "পরীক্ষার সময় কি যথেষ্ট ছিল?", options: ["হ্যাঁ, যথেষ্ট", "কিছুটা কম", "খুব কম"], required: true },
  { type: "mcq", text: "ওয়েবসাইট ব্যবহার করতে কেমন লেগেছে?", options: ["খুব ভালো", "ভালো", "মোটামুটি", "খারাপ"], required: true },
  { type: "mcq", text: "পরের কুইজে কি অংশ নিতে চান?", options: ["অবশ্যই", "হয়তো", "না"], required: false },
  { type: "text", text: "আপনার মতামত ও পরামর্শ লিখুন", options: [], required: false },
];

function Builder({ quizId, call }) {
  const [qs, setQs] = useState(null);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    call((t) => api.adminFeedbackGet(t, quizId)).then((r) => {
      if (!live) return;
      if (r.ok) {
        setQs(r.data.questions || []);
        setOpen(!!r.data.open);
      } else setMsg({ type: "err", text: r.message });
    });
    return () => { live = false; };
  }, [call, quizId]);

  const upd = (i, patch) => setQs(qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= qs.length) return;
    const c = qs.slice();
    [c[i], c[j]] = [c[j], c[i]];
    setQs(c);
  };

  async function save() {
    setBusy(true);
    setMsg(null);
    const res = await call((t) => api.adminFeedbackSave(t, { quizId, open, questions: qs }));
    setBusy(false);
    if (res.ok) {
      setQs(res.data.questions);
      setOpen(res.data.open);
      setMsg({ type: "ok", text: res.data.open ? `সংরক্ষিত — ${bn(res.data.count)}টি প্রশ্ন, ফর্ম চালু: যারা পরীক্ষা শেষ করেছে তারা পোর্টালে ‘মতামত দিন’ বাটন পাবে।` : "সংরক্ষিত — ফর্ম এখন বন্ধ (শিক্ষার্থীরা দেখবে না)।" });
    } else setMsg({ type: "err", text: res.message });
  }

  if (!qs) return msg ? <Msg msg={msg} /> : <Loader />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Btn tone="ghost" onClick={() => setQs([...qs, { id: "", type: "mcq", text: "", options: ["", ""], required: true }])}>+ MCQ প্রশ্ন</Btn>
        <Btn tone="ghost" onClick={() => setQs([...qs, { id: "", type: "text", text: "", options: [], required: false }])}>+ লেখার প্রশ্ন (মতামত-বক্স)</Btn>
        <Btn tone="gold" onClick={() => { if (!qs.length || window.confirm("বর্তমান প্রশ্নগুলো মুছে ডিফল্ট প্রশ্ন বসবে। ঠিক আছে?")) setQs(TEMPLATE.map((q) => ({ ...q, id: "" }))); }}>⚙ ডিফল্ট প্রশ্ন বসান</Btn>
      </div>
      {qs.map((q, i) => (
        <div key={i} className="rounded-xl border-2 border-[var(--color-ink)]/20 bg-white p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display font-extrabold text-[var(--color-ink)]">{bn(i + 1)}.</span>
            <Badge tone={q.type === "mcq" ? "blue" : "gold"}>{q.type === "mcq" ? "MCQ" : "লেখা মতামত"}</Badge>
            <label className="ml-auto flex items-center gap-1.5 text-xs font-semibold">
              <input type="checkbox" className="accent-[var(--color-redpen)]" checked={!!q.required} onChange={(e) => upd(i, { required: e.target.checked })} /> বাধ্যতামূলক
            </label>
            <button onClick={() => move(i, -1)} className="rounded border px-2 text-sm" title="ওপরে">↑</button>
            <button onClick={() => move(i, 1)} className="rounded border px-2 text-sm" title="নিচে">↓</button>
            <button onClick={() => setQs(qs.filter((_, j) => j !== i))} className="rounded border border-[var(--color-redpen)]/50 px-2 text-sm font-bold text-[var(--color-redpen)]">মুছুন</button>
          </div>
          <input className="input mt-2" placeholder="প্রশ্ন লিখুন" maxLength={200} value={q.text} onChange={(e) => upd(i, { text: e.target.value })} />
          {q.type === "mcq" && (
            <div className="mt-2 space-y-1.5">
              {q.options.map((o, k) => (
                <div key={k} className="flex gap-2">
                  <input className="input !py-1.5" placeholder={`অপশন ${bn(k + 1)}`} maxLength={100} value={o} onChange={(e) => upd(i, { options: q.options.map((x, m) => (m === k ? e.target.value : x)) })} />
                  {q.options.length > 2 && <button onClick={() => upd(i, { options: q.options.filter((_, m) => m !== k) })} className="rounded border px-2 text-sm">✕</button>}
                </div>
              ))}
              {q.options.length < 8 && <button onClick={() => upd(i, { options: [...q.options, ""] })} className="text-xs font-bold text-[var(--color-bluepen)] underline">+ অপশন যোগ</button>}
            </div>
          )}
        </div>
      ))}
      {qs.length === 0 && <p className="rounded-xl bg-white p-6 text-center text-sm">কোনো প্রশ্ন নেই — ওপরের বাটন থেকে যোগ করুন বা ‘ডিফল্ট প্রশ্ন বসান’ চাপুন।</p>}
      <label className="flex items-center gap-2 rounded-xl border-2 border-[var(--color-paper-line)] bg-white p-3 text-sm font-bold">
        <input type="checkbox" className="h-4 w-4 accent-[var(--color-greenpen)]" checked={open} onChange={(e) => setOpen(e.target.checked)} />
        ফর্ম চালু (যারা পরীক্ষা শেষ করেছে তারা পোর্টালে ‘মতামত দিন’ দেখবে)
      </label>
      {msg && <Msg msg={msg} />}
      <Btn tone="red" disabled={busy} onClick={save}>{busy ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}</Btn>
    </div>
  );
}

function Results({ quizId, call }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [showList, setShowList] = useState(false);

  const load = useCallback(async () => {
    const r = await call((t) => api.adminFeedbackResults(t, quizId));
    if (r.ok) setD(r.data);
    else setErr(r.message);
  }, [call, quizId]);
  useEffect(() => { load(); }, [load]);

  if (err) return <Msg msg={{ type: "err", text: err }} />;
  if (!d) return <Loader />;

  function csv() {
    const head = ["নাম", "শ্রেণি", "প্রতিষ্ঠান", "মোবাইল", "সময়"];
    const mcqs = d.questions.filter((q) => q.type === "mcq");
    const texts = d.questions.filter((q) => q.type === "text");
    downloadCsv(`feedback-${d.quiz.title}.csv`, [
      ["প্রশ্ন", "অপশন/মতামত", "সংখ্যা", "শতাংশ", "নাম", "শ্রেণি", "প্রতিষ্ঠান", "মোবাইল"],
      ...mcqs.flatMap((q) => q.options.map((o) => [q.text, o.text, o.count, `${o.pct}%`, "", "", "", ""])),
      ...texts.flatMap((q) => q.texts.map((t) => [q.text, t.text, "", "", t.name, t.className, t.institution, csvText(t.phone)])),
      [],
      head,
      ...d.respondents.map((r) => [r.name, r.className, r.institution, csvText(r.phone), r.at]),
    ]);
  }

  const rate = d.eligible ? Math.round((d.total * 1000) / d.eligible) / 10 : 0;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="green">উত্তরদাতা {bn(d.total)} জন</Badge>
        <Badge tone="gray">পরীক্ষা শেষ করেছে {bn(d.eligible)} জন</Badge>
        <Badge tone="blue">সাড়া {bn(rate)}%</Badge>
        {!d.quiz.open && <Badge tone="gold">ফর্ম এখন বন্ধ</Badge>}
        <Btn tone="ghost" onClick={load}>↻ হালনাগাদ</Btn>
        <Btn tone="ghost" onClick={csv}>⬇ CSV</Btn>
      </div>
      {d.questions.map((q, i) => (
        <section key={q.id} className="rounded-xl border-2 border-[var(--color-ink)]/20 bg-white p-3">
          <p className="font-display font-bold text-[var(--color-ink)]">{bn(i + 1)}. {q.text} <span className="text-xs font-normal text-[var(--color-text)]/60">({bn(q.answered)} জন উত্তর দিয়েছে)</span></p>
          {q.type === "mcq" ? (
            <div className="mt-2 space-y-1.5">
              {q.options.map((o, k) => (
                <div key={k} className="text-sm">
                  <div className="flex justify-between"><span>{o.text}</span><b>{bn(o.pct)}% <span className="font-normal text-[var(--color-text)]/60">({bn(o.count)} জন)</span></b></div>
                  <div className="h-2.5 overflow-hidden rounded bg-[var(--color-paper-line)]"><div className="h-full bg-[var(--color-ink)]" style={{ width: `${o.pct}%` }} /></div>
                </div>
              ))}
            </div>
          ) : (
            <ul className="mt-2 space-y-2">
              {q.texts.map((t, k) => (
                <li key={k} className="rounded-lg bg-[var(--color-paper)] p-2.5 text-sm">
                  <p className="whitespace-pre-wrap">{t.text}</p>
                  <p className="mt-1 text-[0.7rem] text-[var(--color-text)]/65">— <b>{t.name}</b> · {t.className} · {t.institution} · {t.phone} · {fmtDateTime(t.at)}</p>
                </li>
              ))}
              {q.texts.length === 0 && <li className="text-sm text-[var(--color-text)]/60">এখনো কেউ লেখেনি।</li>}
            </ul>
          )}
        </section>
      ))}
      <button onClick={() => setShowList(!showList)} className="text-sm font-bold text-[var(--color-bluepen)] underline">{showList ? "▲" : "▼"} কে কে মতামত দিয়েছে ({bn(d.total)} জন)</button>
      {showList && (
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left text-sm">
            <thead><tr className="text-xs text-[var(--color-text)]/65"><th className="p-2">নাম</th><th>শ্রেণি</th><th>প্রতিষ্ঠান</th><th>মোবাইল</th><th>সময়</th></tr></thead>
            <tbody>
              {d.respondents.map((r, i) => (
                <tr key={i} className="border-t border-[var(--color-paper-line)]"><td className="p-2 font-semibold">{r.name}</td><td>{r.className}</td><td>{r.institution}</td><td>{r.phone}</td><td className="text-xs">{fmtDateTime(r.at)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function FeedbackTab({ call }) {
  const [quizId, setQuizId] = useState("");
  const [sub, setSub] = useState("results");
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="nq-serif text-2xl font-black text-[var(--color-ink)]">💬 ফিডব্যাক</h2>
          <p className="text-sm text-[var(--color-text)]/70">পরীক্ষার পর শিক্ষার্থীদের মতামত নিন — আপনি MCQ ও লেখার প্রশ্ন বানাবেন, ফলাফলে কোন অপশনে কত % এবং কে কী লিখেছে দেখবেন।</p>
        </div>
        <QuizSelect call={call} value={quizId} onChange={setQuizId} />
      </div>
      {!quizId ? (
        <p className="mt-6 text-sm">উপরে একটি কুইজ বেছে নিন।</p>
      ) : (
        <>
          <div className="mt-4 flex gap-1.5 border-b-2 border-[var(--color-ink)]/15 pb-2">
            {[["results", "📊 ফলাফল"], ["build", "✍ প্রশ্ন বানান"]].map(([k, l]) => (
              <button key={k} onClick={() => setSub(k)} className={`rounded-lg px-3.5 py-1.5 font-display text-sm font-bold ${sub === k ? "bg-[var(--color-ink)] text-white" : "border border-[var(--color-ink)]/20 bg-white text-[var(--color-ink)]"}`}>{l}</button>
            ))}
          </div>
          <div className="mt-4">{sub === "build" ? <Builder key={quizId} quizId={quizId} call={call} /> : <Results key={quizId} quizId={quizId} call={call} />}</div>
        </>
      )}
    </div>
  );
}
