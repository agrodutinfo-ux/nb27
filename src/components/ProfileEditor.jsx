import { useState } from "react";
import { api } from "../lib/api";
import NameFields from "./NameFields";
import { BN_NAME_ERROR, CLASSES, DIVISIONS, EN_NAME_ERROR, INST_EN_ERROR, cleanInstEn, validBnName, validEnName, validInstEn } from "../lib/names";

/** শিক্ষার্থী নিজের প্রোফাইল পরে শুধরে নেওয়ার ফর্ম (নাম বাংলা/ইংরেজি, শ্রেণি, প্রতিষ্ঠান, বিভাগ)। */
export default function ProfileEditor({ token, profile, onSaved, onClose }) {
  const [f, setF] = useState({
    name: profile.name || "",
    nameEn: profile.nameEn || "",
    className: profile.className || "",
    institution: profile.institution || "",
    institutionEn: profile.institutionEn || "",
    whatsapp: profile.whatsapp || "",
    division: profile.division || "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    setErr("");
    const data = { ...f, name: f.name.trim(), nameEn: f.nameEn.trim(), institution: f.institution.trim(), institutionEn: f.institutionEn.trim() };
    if (!validBnName(data.name)) return setErr(BN_NAME_ERROR);
    if (!validEnName(data.nameEn)) return setErr(EN_NAME_ERROR);
    if (data.institution.length < 2) return setErr("প্রতিষ্ঠানের নাম লিখুন।");
    if (!validInstEn(data.institutionEn)) return setErr(INST_EN_ERROR);
    if (data.whatsapp && !/^01[0-9]{9}$/.test(data.whatsapp)) return setErr("WhatsApp নম্বর সঠিক নয় (01XXXXXXXXX) — না থাকলে ঘরটি ফাঁকা রাখুন।");
    if (!data.className || !data.division) return setErr("শ্রেণি ও বিভাগ বেছে নিন।");
    setBusy(true);
    try {
      const res = await api.updateProfile(token, data);
      if (!res.ok) return setErr(res.message || "প্রোফাইল সংরক্ষণ করা যায়নি।");
      onSaved(res.data.profile);
    } catch {
      setErr("সার্ভারের সাথে সংযোগ করা যায়নি — আবার চেষ্টা করুন।");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="mt-4 space-y-4 rounded-xl border-2 border-dashed border-[var(--color-ink)]/30 bg-[var(--color-paper)] p-4">
      <p className="text-sm text-[var(--color-text)]/75">
        নাম বা তথ্যে ভুল থাকলে এখান থেকে শুধরে নিন — সনদে নতুন তথ্যই ছাপা হবে। মোবাইল নম্বর ও ইমেইল বদলানো যায় না, বদলাতে চাইলে{" "}
        <a href="/contact" className="underline">যোগাযোগ</a> করুন।
      </p>
      {err && <p className="rounded-lg bg-[var(--color-redpen)]/10 px-3 py-2 text-sm font-medium text-[var(--color-redpen)]">{err}</p>}

      <NameFields name={f.name} nameEn={f.nameEn} onChange={(patch) => setF((x) => ({ ...x, ...patch }))} />

      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-[var(--color-ink)]">শ্রেণি</span>
        <select className="input" required value={f.className} onChange={set("className")}>
          <option value="">নির্বাচন করুন</option>
          {CLASSES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-[var(--color-ink)]">প্রতিষ্ঠানের নাম</span>
        <input className="input" required value={f.institution} onChange={set("institution")} maxLength={120} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-[var(--color-ink)]">Institution Name (in English)</span>
        <input className="input" required value={f.institutionEn} onChange={(e) => setF((x) => ({ ...x, institutionEn: cleanInstEn(e.target.value) }))} maxLength={120} placeholder="e.g. Jamalpur Zilla School" autoComplete="off" />
        <span className="mt-1 block text-xs text-[var(--color-text)]/60">ইংরেজি সনদে এই নামটি ছাপা হবে।</span>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-[var(--color-ink)]">WhatsApp নম্বর (ঐচ্ছিক)</span>
        <input className="input" value={f.whatsapp} onChange={(e) => setF((x) => ({ ...x, whatsapp: e.target.value.replace(/[^0-9]/g, "").slice(0, 11) }))} placeholder="01XXXXXXXXX" inputMode="numeric" maxLength={11} />
        <span className="mt-1 block text-xs text-[var(--color-text)]/60">ফাঁকা রাখলে মোবাইল নম্বরেই WhatsApp-এ বার্তা যাবে।</span>
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-[var(--color-ink)]">বিভাগ</span>
        <select className="input" required value={f.division} onChange={set("division")}>
          <option value="">নির্বাচন করুন</option>
          {DIVISIONS.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </label>

      <div className="flex gap-3">
        <button type="submit" disabled={busy} className="rounded-xl bg-[var(--color-ink)] px-5 py-2.5 font-display font-bold text-[var(--color-paper)] disabled:opacity-60">
          {busy ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}
        </button>
        <button type="button" onClick={onClose} className="rounded-xl border-2 border-[var(--color-ink)]/30 px-5 py-2.5 font-display font-bold text-[var(--color-ink)]">
          বাতিল
        </button>
      </div>
    </form>
  );
}
