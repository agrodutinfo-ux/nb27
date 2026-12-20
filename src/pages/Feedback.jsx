import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../lib/api";
import Loader from "../components/Loader";

/** শিক্ষার্থীর মতামত-ফর্ম: অ্যাডমিনের বানানো MCQ + লেখা মতামত */
export default function Feedback() {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const token = localStorage.getItem("nbq_student_token");
  const [form, setForm] = useState(null);
  const [answers, setAnswers] = useState({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      navigate("/student/login");
      return;
    }
    api
      .feedbackForm(token, quizId)
      .then((r) => {
        if (r.ok) {
          setForm(r.data);
          setAnswers(r.data.answers || {});
        } else if (r.code === "AUTH") navigate("/student/login");
        else setErr(r.message || "ফর্ম আনা যায়নি");
      })
      .catch(() => setErr("সার্ভারের সাথে সংযোগ করা যায়নি"));
  }, [token, quizId, navigate]);

  async function submit(e) {
    e.preventDefault();
    setErr("");
    for (const q of form.questions) {
      const v = answers[q.id];
      if (q.required && (v === undefined || v === "" || v === null)) return setErr(`‘${q.text}’ — উত্তর দিন।`);
    }
    setBusy(true);
    try {
      const r = await api.submitFeedback(token, quizId, answers);
      if (r.ok) setDone(true);
      else setErr(r.message || "জমা হয়নি");
    } catch {
      setErr("সার্ভারের সাথে সংযোগ করা যায়নি — আবার চেষ্টা করুন।");
    } finally {
      setBusy(false);
    }
  }

  if (!form && !err) return <Loader />;
  if (!form)
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <p className="rounded-xl bg-[var(--color-redpen)]/10 p-5 font-semibold text-[var(--color-redpen)]">{err}</p>
        <Link to="/student" className="mt-4 inline-block font-bold text-[var(--color-ink)] underline">← পোর্টালে ফিরুন</Link>
      </div>
    );
  if (done)
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[var(--color-greenpen)] text-3xl text-white">✓</div>
        <h1 className="nq-serif mt-4 text-2xl font-black text-[var(--color-ink)]">ধন্যবাদ!</h1>
        <p className="mt-2 text-[var(--color-text)]/80">আপনার মতামত জমা হয়েছে। এটা আমাদের পরের কুইজ আরও ভালো করতে সাহায্য করবে।</p>
        <Link to="/student" className="mt-6 inline-block rounded-xl bg-[var(--color-ink)] px-6 py-2.5 font-display font-bold text-white">পোর্টালে ফিরুন</Link>
      </div>
    );

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="nq-serif text-2xl font-black text-[var(--color-ink)]">💬 আপনার মতামত</h1>
      <p className="mt-1 text-sm text-[var(--color-text)]/70">{form.quizTitle}{form.submitted ? " — আপনি আগেই মতামত দিয়েছেন; বদলে আবার জমা দিতে পারেন।" : ""}</p>
      <form onSubmit={submit} className="mt-6 space-y-6">
        {form.questions.map((q, i) => (
          <div key={q.id} className="rounded-2xl border-2 border-[var(--color-ink)]/20 bg-white p-4">
            <p className="font-display font-bold text-[var(--color-ink)]">
              {i + 1}. {q.text} {q.required && <span className="text-[var(--color-redpen)]">*</span>}
            </p>
            {q.type === "mcq" ? (
              <div className="mt-3 space-y-2">
                {q.options.map((o, k) => (
                  <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2.5 ${answers[q.id] === k ? "border-[var(--color-ink)] bg-[var(--color-ink)]/8" : "border-[var(--color-paper-line)]"}`}>
                    <input type="radio" name={q.id} className="h-4 w-4 accent-[var(--color-ink)]" checked={answers[q.id] === k} onChange={() => setAnswers({ ...answers, [q.id]: k })} />
                    <span>{o}</span>
                  </label>
                ))}
              </div>
            ) : (
              <textarea className="input mt-3 min-h-28" maxLength={1000} placeholder="এখানে আপনার মতামত লিখুন…" value={answers[q.id] || ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} />
            )}
          </div>
        ))}
        {err && <p className="rounded-lg bg-[var(--color-redpen)]/10 px-3 py-2 text-sm font-semibold text-[var(--color-redpen)]">{err}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-[var(--color-redpen)] px-6 py-3 font-display text-lg font-bold text-white disabled:opacity-60">
          {busy ? "জমা হচ্ছে…" : form.submitted ? "বদলে জমা দিন" : "মতামত জমা দিন"}
        </button>
        <p className="text-center text-xs text-[var(--color-text)]/55">আপনার নাম ও প্রতিষ্ঠানসহ মতামত আয়োজকরা দেখতে পাবেন।</p>
      </form>
    </div>
  );
}
