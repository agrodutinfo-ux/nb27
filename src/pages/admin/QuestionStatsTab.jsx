import { useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { bn } from "../../lib/format";
import { downloadCsv } from "../../lib/printPdf";
import { Badge, Btn, Msg } from "./ui";
import { QuizSelect } from "./MonitorTab";
import Loader from "../../components/Loader";

/** প্রশ্ন-বিশ্লেষণ: প্রতিটি প্রশ্নে কোন অপশনে কত %, ঠিক/ভুল/উত্তরহীন কত % */
export default function QuestionStatsTab({ call }) {
  const [quizId, setQuizId] = useState("");
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [sort, setSort] = useState("hard");
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!quizId) return;
    let live = true;
    setD(null);
    setErr("");
    call((t) => api.adminQuestionStats(t, quizId)).then((r) => {
      if (!live) return;
      if (r.ok) setD(r.data);
      else setErr(r.message || "বিশ্লেষণ করা যায়নি");
    });
    return () => { live = false; };
  }, [call, quizId]);

  const rows = useMemo(() => {
    if (!d) return [];
    const s = q.trim().toLowerCase();
    const list = d.rows.filter((r) => !s || r.text.toLowerCase().includes(s));
    if (sort === "hard") return list.slice().sort((a, b) => a.pRight - b.pRight);
    if (sort === "easy") return list.slice().sort((a, b) => b.pRight - a.pRight);
    return list;
  }, [d, sort, q]);

  function csv() {
    downloadCsv(`question-analysis-${d.quiz.title}.csv`, [
      ["প্রশ্ন", "কতজন পেয়েছে", "ঠিক %", "ভুল %", "উত্তর-না-দেওয়া %", "অপশন (সঠিকটি * চিহ্নিত) — %"],
      ...d.rows.map((r) => [r.text, r.assigned, r.pRight, r.pWrong, r.pUnanswered, r.options.map((o) => `${o.correct ? "*" : ""}${o.text}: ${o.pct}%`).join(" | ")]),
    ]);
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="nq-serif text-2xl font-black text-[var(--color-ink)]">📊 প্রশ্ন-বিশ্লেষণ</h2>
          <p className="text-sm text-[var(--color-text)]/70">কোন প্রশ্নে কোন অপশনে কত শতাংশ গেছে, কত % ঠিক, কত % ভুল। ফলাফল-তালিকায় গণ্য হওয়া শিক্ষার্থীদের ভিত্তিতে; প্রতি শিক্ষার্থী প্রশ্ন-ব্যাংকের নির্দিষ্ট কিছু প্রশ্ন পায়, তাই শতাংশ ‘যারা প্রশ্নটি পেয়েছে’ তাদের মধ্যে।</p>
        </div>
        <QuizSelect call={call} value={quizId} onChange={setQuizId} />
      </div>
      {!quizId && <p className="mt-6 text-sm">উপরে একটি কুইজ বেছে নিন।</p>}
      {quizId && !d && !err && <Loader />}
      {err && <div className="mt-4"><Msg msg={{ type: "err", text: err }} /></div>}
      {d && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge tone="gray">শিক্ষার্থী {bn(d.students)} জন</Badge>
            <Badge tone="green">গড় ঠিক {bn(d.overall.pRight)}%</Badge>
            <Badge tone="red">গড় ভুল {bn(d.overall.pWrong)}%</Badge>
            <Badge tone="gold">উত্তরহীন {bn(d.overall.pUnanswered)}%</Badge>
            <select className="input !w-auto" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="hard">সবচেয়ে কঠিন আগে</option>
              <option value="easy">সবচেয়ে সহজ আগে</option>
              <option value="bank">যেমন আছে</option>
            </select>
            <input className="input !w-48" placeholder="প্রশ্ন খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
            <Btn tone="ghost" onClick={csv}>⬇ CSV</Btn>
          </div>
          <div className="mt-3 space-y-3">
            {rows.map((r, i) => (
              <div key={r.id} className="rounded-xl border-2 border-[var(--color-ink)]/15 bg-white p-3">
                <p className="font-display text-sm font-bold text-[var(--color-ink)]">{bn(i + 1)}. {r.text}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                  <Badge tone="gray">পেয়েছে {bn(r.assigned)} জন</Badge>
                  <Badge tone="green">ঠিক {bn(r.pRight)}% ({bn(r.right)})</Badge>
                  <Badge tone="red">ভুল {bn(r.pWrong)}% ({bn(r.wrong)})</Badge>
                  <Badge tone="gold">উত্তরহীন {bn(r.pUnanswered)}% ({bn(r.unanswered)})</Badge>
                </div>
                <div className="mt-2 space-y-1">
                  {r.options.map((o, k) => (
                    <div key={k} className="text-xs">
                      <div className="flex justify-between gap-2">
                        <span className={o.correct ? "font-extrabold text-[var(--color-greenpen)]" : ""}>{o.correct ? "✓ " : ""}{o.text}</span>
                        <b>{bn(o.pct)}% <span className="font-normal text-[var(--color-text)]/55">({bn(o.count)})</span></b>
                      </div>
                      <div className="h-2 overflow-hidden rounded bg-[var(--color-paper-line)]"><div className={`h-full ${o.correct ? "bg-[var(--color-greenpen)]" : "bg-[var(--color-redpen)]/70"}`} style={{ width: `${o.pct}%` }} /></div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {rows.length === 0 && <p className="rounded-xl bg-white p-6 text-center text-sm">দেখানোর মতো প্রশ্ন নেই।</p>}
          </div>
        </>
      )}
    </div>
  );
}
