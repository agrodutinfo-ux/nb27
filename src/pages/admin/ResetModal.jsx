import { useState } from "react";
import { api } from "../../lib/api";
import { bn } from "../../lib/format";
import { Btn, Field, Modal, Msg } from "./ui";

/** যেকোনো অবস্থার (জমা/বাতিল/অটো-জমা/চলমান) পরীক্ষা রিসেট — শিক্ষার্থী প্রবেশের সময়ের মধ্যে আবার ঢুকে শুরু থেকে দিতে পারে */
export default function ResetModal({ row, quiz, call, onClose, onDone }) {
  const [late, setLate] = useState("0");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const closeMs = quiz && quiz.startAt ? new Date(quiz.startAt).getTime() + (quiz.entryWindowMin || 0) * 60000 : 0;
  const windowClosed = closeMs && Date.now() > closeMs;

  async function go() {
    setBusy(true);
    const res = await call((t) => api.adminResetAttempt(t, row.id, Math.max(0, Math.floor(+late || 0))));
    setBusy(false);
    if (res.ok) onDone(row, +late || 0);
    else setMsg({ type: "err", text: res.message });
  }

  return (
    <Modal title={`${row.name} — পরীক্ষা রিসেট`} onClose={onClose}>
      <div className="space-y-3 text-sm">
        <p className="rounded-lg bg-[var(--color-redpen)]/8 px-3 py-2 text-xs">
          বর্তমান অবস্থা: <b>{row.statusLabel || row.status}</b>. রিসেট করলে এই চেষ্টার <b>উত্তর, নম্বর, নম্বর-কর্তন ও ভাইভার তথ্য মুছে যাবে</b> (আর ফেরানো যাবে না)। শিক্ষার্থী প্রবেশের সময়ের মধ্যে আবার ঢুকে <b>শুরু থেকে, পুরো সময় নিয়ে</b> পরীক্ষা দিতে পারবে। নতুন করে প্রশ্ন সাজানো হবে।
        </p>
        {quiz && quiz.resultPublished && <p className="rounded-lg bg-[var(--color-marigold)]/20 px-3 py-2 text-xs text-[var(--color-marigold-dark)]">⚠ ফলাফল প্রকাশিত — রিসেটে এই শিক্ষার্থী তালিকা থেকে সরে যাবে ও র‍্যাংক বদলাবে।</p>}
        <Field
          label="প্রবেশের সময় পার হয়ে গেলে, ঢোকার জন্য অতিরিক্ত সুযোগ (মিনিট)"
          hint={windowClosed ? "⚠ এই কুইজে প্রবেশের সময়সীমা শেষ — তাই এখানে মিনিট না দিলে শিক্ষার্থী আর ঢুকতে পারবে না।" : "প্রবেশের সময় এখনো বাকি থাকলে ০ রাখুন (সময়ের মধ্যেই ঢুকতে পারবে)।"}
        >
          <input type="number" min="0" max="1440" className="input !w-32" value={late} onChange={(e) => setLate(e.target.value)} />
        </Field>
        {+late > 0 && <p className="text-xs">রিসেটের পর {bn(+late)} মিনিটের মধ্যে শিক্ষার্থী ঢুকতে পারবে।</p>}
        <Msg msg={msg} />
        <div className="flex justify-end gap-2">
          <Btn tone="ghost" onClick={onClose}>বাতিল</Btn>
          <Btn tone="red" disabled={busy} onClick={go}>{busy ? "রিসেট হচ্ছে…" : "হ্যাঁ, রিসেট করুন"}</Btn>
        </div>
      </div>
    </Modal>
  );
}
