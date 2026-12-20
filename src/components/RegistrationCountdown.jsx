import { useEffect } from "react";
import Countdown, { useCountdown } from "./Countdown";
import { fmtDateTime } from "../lib/format";

/** নিবন্ধন বন্ধ হতে বাকি সময় (ডেডলাইন সেট করা থাকলে)। শেষ হলে onExpire ডাকে — পাতা নিজে ‘বন্ধ’ অবস্থায় যায়। */
export default function RegistrationCountdown({ settings, offset = 0, dark = false, onExpire }) {
  const target = settings?.registrationDeadlineMs || 0;
  const left = useCountdown(target || null, offset);
  useEffect(() => {
    if (left && left.expired && onExpire) onExpire();
  }, [left && left.expired]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!target || !left || left.expired || settings.registrationClosed) return null;
  const urgent = left.d === 0 && left.h < 24;
  return (
    <div className={`rounded-2xl border-2 px-4 py-3 ${dark ? "border-[var(--color-marigold)]/60 bg-black/25 text-[var(--color-paper)]" : "border-[var(--color-marigold)]/70 bg-[var(--color-marigold)]/15 text-[var(--color-ink)]"}`}>
      <p className={`font-display text-sm font-bold ${urgent ? "text-[var(--color-redpen)]" : dark ? "text-[var(--color-marigold)]" : "text-[var(--color-marigold-dark)]"}`}>
        {urgent ? "🔥 শেষ সুযোগ — " : "⏳ "}নিবন্ধন বন্ধ হতে বাকি
      </p>
      <Countdown targetMs={target} offset={offset} className="mt-1.5" />
      <p className={`mt-1.5 text-xs ${dark ? "text-white/70" : "text-[var(--color-text)]/65"}`}>শেষ সময়: {fmtDateTime(new Date(target).toISOString())}</p>
    </div>
  );
}
