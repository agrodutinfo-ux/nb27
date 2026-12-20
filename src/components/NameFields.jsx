import { useState } from "react";
import { cleanBnName, cleanEnName } from "../lib/names";

/** বাংলা নাম + ইংরেজি নামের দুটি ঘর। নিবন্ধন ও প্রোফাইল-সম্পাদনা দুই জায়গাতেই এটাই ব্যবহার হয়। */
export default function NameFields({ name, nameEn, onChange }) {
  const [bnWarn, setBnWarn] = useState(false);
  const [enWarn, setEnWarn] = useState(false);

  return (
    <>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-[var(--color-ink)]">শিক্ষার্থীর নাম (বাংলায়)</span>
        <input
          className="input"
          required
          value={name}
          lang="bn"
          autoComplete="off"
          onChange={(e) => {
            const raw = e.target.value;
            const v = cleanBnName(raw);
            setBnWarn(v !== raw.replace(/ {2,}/g, " ").slice(0, 80) && raw.length > 0);
            onChange({ name: v });
          }}
          placeholder="যেমনঃ রিয়ন খান"
        />
        <span className={`mt-1 block text-xs ${bnWarn ? "font-semibold text-[var(--color-redpen)]" : "text-[var(--color-text)]/60"}`}>
          {bnWarn ? "শুধু বাংলা অক্ষর চলবে — ইংরেজি অক্ষর বা সংখ্যা বাদ দেওয়া হয়েছে।" : "শুধু বাংলা অক্ষরে লিখুন (ইংরেজি অক্ষর ও সংখ্যা চলবে না)।"}
        </span>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-[var(--color-ink)]">Student&apos;s Name (in English)</span>
        <input
          className="input"
          required
          value={nameEn}
          autoComplete="off"
          autoCapitalize="words"
          onChange={(e) => {
            const raw = e.target.value;
            const v = cleanEnName(raw);
            setEnWarn(v !== raw.replace(/ {2,}/g, " ").slice(0, 80) && raw.length > 0);
            onChange({ nameEn: v });
          }}
          placeholder="e.g. Rion Khan"
        />
        <span className={`mt-1 block text-xs ${enWarn ? "font-semibold text-[var(--color-redpen)]" : "text-[var(--color-text)]/60"}`}>
          {enWarn ? "Only English letters are allowed here." : "সনদে বাংলা নামের নিচে এই ইংরেজি নামটিও ছাপা হবে — বানান ঠিকমতো লিখুন।"}
        </span>
      </label>
    </>
  );
}
