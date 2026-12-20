import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { bn } from "../../lib/format";
import { Btn, Modal } from "./ui";
import Loader from "../../components/Loader";

/** ফলাফল/সনদ প্রকাশের আগে বাকি-কাজের তালিকা। সব ঠিক থাকলে সবুজ; নইলে সতর্কতা — তবুও প্রকাশ করা যায় */
export default function PublishCheck({ quizId, what = "ফলাফল", call, onProceed, onClose, goTo }) {
  const [c, setC] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    call((t) => api.adminPublishCheck(t, quizId)).then((r) => {
      if (!live) return;
      if (r.ok) setC(r.data);
      else setErr(r.message || "যাচাই করা যায়নি");
    });
    return () => {
      live = false;
    };
  }, [call, quizId]);

  const items = c
    ? [
        { ok: c.inProgress === 0, tab: "monitor", text: c.inProgress ? `এখনো ${bn(c.inProgress)} জন পরীক্ষা দিচ্ছে — তারা এখন ফলাফলে ধরা পড়বে না` : "চলমান কোনো পরীক্ষা নেই" },
        { ok: c.highUnreviewed === 0, tab: "review", text: c.highUnreviewed ? `উচ্চ ঝুঁকির ${bn(c.highUnreviewed)} জনের রিভিউ বাকি (‘ঠিক আছে’ চিহ্নিত নয়)` : "উচ্চ ঝুঁকির সবার রিভিউ হয়েছে" },
        { ok: c.midUnreviewed === 0, soft: true, tab: "review", text: c.midUnreviewed ? `মাঝারি ঝুঁকির ${bn(c.midUnreviewed)} জন এখনো দেখা হয়নি` : "মাঝারি ঝুঁকির সবাই দেখা হয়েছে" },
        { ok: c.winnersUncleared === 0, tab: "review", text: c.winnersUncleared ? `শীর্ষ ${bn(c.topN)} জনের মধ্যে ${bn(c.winnersUncleared)} জন ‘ঠিক আছে’ চিহ্নিত নয়${c.winnersRisky.length ? ` (ঝুঁকিপূর্ণ: ${c.winnersRisky.slice(0, 4).join(", ")}${c.winnersRisky.length > 4 ? " …" : ""})` : ""}` : `শীর্ষ ${bn(c.topN)} জনের সবাই যাচাই হয়েছে`, important: true },
        { ok: c.vivaPending === 0, tab: "viva", text: c.vivaPending ? `${bn(c.vivaPending)} জনের ভাইভা বাকি${c.vivaNoSlot ? ` (এর মধ্যে ${bn(c.vivaNoSlot)} জনের স্লটই নেই)` : ""} — ভাইভার নম্বর না হওয়া পর্যন্ত তারা তালিকায় নেই` : "ভাইভার কোনো বাকি নেই" },
        { ok: c.flagged === 0, soft: true, tab: "review", text: c.flagged ? `${bn(c.flagged)} জন ‘সন্দেহজনক’ চিহ্নিত আছে — সিদ্ধান্ত নিয়েছেন তো?` : "‘সন্দেহজনক’ চিহ্নিত কেউ নেই" },
      ]
    : [];
  const problems = items.filter((i) => !i.ok && !i.soft).length;

  return (
    <Modal title={`${what} প্রকাশের আগে — চেকলিস্ট`} onClose={onClose}>
      {!c && !err && <Loader label="যাচাই হচ্ছে…" />}
      {err && <p className="text-sm font-semibold text-[var(--color-redpen)]">{err}</p>}
      {c && (
        <div className="space-y-3 text-sm">
          <ul className="space-y-1.5">
            {items.map((i, k) => (
              <li key={k} className={`flex items-start gap-2 rounded-lg px-3 py-2 ${i.ok ? "bg-[var(--color-greenpen)]/8" : i.soft ? "bg-[var(--color-marigold)]/15" : "bg-[var(--color-redpen)]/8"}`}>
                <span className="mt-0.5">{i.ok ? "✅" : i.soft ? "ℹ️" : "⚠️"}</span>
                <span className="flex-1">{i.text}</span>
                {!i.ok && goTo && (
                  <button onClick={() => goTo(i.tab)} className="whitespace-nowrap text-xs font-bold text-[var(--color-bluepen)] underline">দেখুন →</button>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-[var(--color-text)]/65">মোট জমা-হওয়া পরীক্ষা: {bn(c.total)} জন। এই তালিকা শুধু সতর্কতা — চাইলে তবুও প্রকাশ করতে পারেন।</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Btn tone="ghost" onClick={onClose}>এখন না</Btn>
            <Btn tone={problems ? "gold" : "green"} onClick={onProceed}>{problems ? `তবুও ${what} প্রকাশ করুন` : `✓ সব ঠিক — ${what} প্রকাশ করুন`}</Btn>
          </div>
        </div>
      )}
    </Modal>
  );
}
