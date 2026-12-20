import { isRegistrationClosed } from "../lib/useSettings";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { bn, fmtDateTime } from "../lib/format";
import Countdown from "../components/Countdown";
import RegistrationCountdown from "../components/RegistrationCountdown";
import FireworksArt from "../components/FireworksArt";

const RIBBON = [
  "বিদায় ২০২৬ — স্বাগতম ২০২৭",
  "২০২৬ সালের ঘটনাপ্রবাহের ওপর কুইজ",
  "নববর্ষ কুইজ-২০২৭",
  "সকল শ্রেণির জন্য উন্মুক্ত",
  "সর্বোচ্চ নম্বর, সর্বনিম্ন সময় — বিজয়ী সেই",
  "অগ্রদূত-এর আয়োজনে",
];

const FEATURES = [
  { glyph: "⚡", title: "লাইভ কুইজ", text: "সারা বাংলাদেশ একসাথে পরীক্ষা দেয়।", accent: "var(--color-redpen)", bg: "১" },
  { glyph: "🔀", title: "নতুন প্রশ্নের সমাহার", text: "প্রচলিত ধারার বাইরে নতুন চিন্তার উন্মেষ", accent: "var(--color-ink)", bg: "২" },
  { glyph: "⏱", title: "ফলাফল ঘোষণা", text: "সর্বনিম্ন সময়ে সর্বোচ্চ স্কোরধারী হবে বিজয়ী।", accent: "var(--color-marigold-dark)", bg: "৩" },
  { glyph: "🛡", title: "নকলমুক্ত পরীক্ষা ব্যবস্থা", text: "সার্বক্ষণিক নজরদারি নিশ্চিত করা হবে", accent: "var(--color-greenpen)", bg: "৪" },
];

const STEPS = [
  { t: "নিবন্ধন করুন", d: "নাম, শ্রেণি, প্রতিষ্ঠান ও যোগাযোগের তথ্য দিন।" },
  { t: "ফি পাঠান", d: "বিকাশে নিবন্ধন ফি পাঠিয়ে ট্রানজেকশন আইডি দিন।" },
  { t: "কনফার্মেশন", d: "যাচাই শেষে ইমেইলে কনফার্মেশন পাবেন।" },
  { t: "লাইভ কুইজ দিন", d: "লগইন করে নির্ধারিত সময়ে কুইজে অংশ নিন।" },
];

const FACTS = [
  { year: "ফেব্রুয়ারি", title: "ত্রয়োদশ জাতীয় সংসদ নির্বাচন", text: "২০২৪ সালের গণ-অভ্যুত্থানের পর প্রথম জাতীয় নির্বাচন অনুষ্ঠিত হয় ১২ ফেব্রুয়ারি ২০২৬। বিএনপি দুই-তৃতীয়াংশের বেশি আসনে জয়ী হয়, আর ১৭ ফেব্রুয়ারি তারেক রহমান প্রধানমন্ত্রী হিসেবে শপথ নেন। একই দিনে জুলাই সনদের ওপর গণভোটও হয়।" },
  { year: "এপ্রিল", title: "আর্টেমিস ২: চাঁদের পাশ দিয়ে ফেরা", text: "১ এপ্রিল উৎক্ষেপণের পর নাসার আর্টেমিস ২ মিশনের চার নভোচারী চাঁদের পাশ দিয়ে ঘুরে ১০ এপ্রিল প্রশান্ত মহাসাগরে নিরাপদে নামেন — অর্ধশতাব্দীরও বেশি সময় পর মানুষের প্রথম চন্দ্র-যাত্রা।" },
  { year: "জুলাই", title: "ফিফা বিশ্বকাপ ২০২৬", text: "যুক্তরাষ্ট্র, কানাডা ও মেক্সিকোয় প্রথমবার ৪৮ দলের বিশ্বকাপ। ১৯ জুলাইয়ের ফাইনালে অতিরিক্ত সময়ে আর্জেন্টিনাকে ১–০ গোলে হারিয়ে স্পেন দ্বিতীয়বারের মতো বিশ্বচ্যাম্পিয়ন হয়।" },
];

export default function Home() {
  const [settings, setSettings] = useState(null);
  const [offset, setOffset] = useState(0);
  const [openFact, setOpenFact] = useState(null);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        if (res.ok) {
          setSettings(res.data);
          if (res.data.serverNow) setOffset(res.data.serverNow - Date.now());
        }
      })
      .catch(() => {});
  }, []);

  const closed = isRegistrationClosed(settings);
  const fee = settings?.regFee || 16;
  const quiz = settings?.nextQuiz;
  const quizMs = quiz ? new Date(quiz.startAt).getTime() : 0;

  return (
    <div>
      {settings?.maintenanceMode && (
        <div className="bg-[var(--color-redpen)] px-4 py-2 text-center text-sm font-semibold text-white">
          সাইটটি বর্তমানে রক্ষণাবেক্ষণের কাজ চলছে; কিছুক্ষণ পর আবার চেষ্টা করুন।
        </div>
      )}

      {/* ---------- হিরো ---------- */}
      <section className="nq-hero">
        <div className="relative mx-auto grid max-w-5xl items-center gap-10 px-4 pb-32 pt-12 md:grid-cols-[1.15fr_1fr] md:pb-36 md:pt-16">
          <div className="relative z-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--color-marigold)]/60 bg-black/20 px-3 py-1 text-xs font-semibold text-[var(--color-marigold)]">
              <svg viewBox="0 0 24 24" className="nq-flag h-4 w-4" aria-hidden="true">
                <path d="M12 1l2.6 7.4L22 11l-7.4 2.6L12 21l-2.6-7.4L2 11l7.4-2.6z" fill="#f4b52e" />
              </svg>
              নতুন বছর ২০২৭ উপলক্ষে
            </span>
            <h1 className="nq-serif mt-4 text-5xl font-black leading-[1.1] sm:text-6xl">
              নববর্ষ <span className="text-[var(--color-marigold)]">কুইজ</span>-২০২৭
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-[var(--color-paper)]/85">
              বিদায়ী ২০২৬ সালে যা কিছু ঘটে গেছে, তার ওপর অগ্রদূত আয়োজিত অনলাইন লাইভ কুইজ। সকল শ্রেণির শিক্ষার্থী অংশ নিতে পারবে-
              নিবন্ধন ফি মাত্র <b className="text-[var(--color-marigold)]">৳{bn(fee)}</b>।
            </p>

            {!closed && settings?.registrationDeadlineMs > 0 && (
              <div className="mt-6 max-w-md">
                <RegistrationCountdown settings={settings} offset={offset} dark onExpire={() => setSettings((s) => ({ ...s, registrationClosed: true }))} />
              </div>
            )}
            <div className="mt-7 flex flex-wrap gap-3">
              {closed ? (
                <span className="rounded-xl border-2 border-white/40 px-7 py-3 font-display text-base font-extrabold text-white/80">⏰ নিবন্ধন বন্ধ</span>
              ) : (
                <Link
                to="/register"
                className="rounded-xl bg-[var(--color-marigold)] px-7 py-3 font-display text-base font-extrabold text-[var(--color-ink-dark)] shadow-lg transition hover:-translate-y-0.5 hover:brightness-110"
              >
                এখনই নিবন্ধন করুন →
              </Link>
              )}
              <Link
                to="/student/login"
                className="rounded-xl border-2 border-[var(--color-paper)]/70 px-7 py-3 font-display text-base font-bold text-[var(--color-paper)] transition hover:bg-[var(--color-paper)] hover:text-[var(--color-ink)]"
              >
                লগইন
              </Link>
            </div>

            <div className="mt-7 flex flex-wrap gap-2 text-xs font-semibold">
              {["সকল শ্রেণি", `ফি ৳${bn(fee)}`, "শুধু MCQ", "লাইভ ও র‍্যান্ডম"].map((c) => (
                <span key={c} className="rounded-full border border-[var(--color-paper)]/30 bg-white/10 px-3 py-1">
                  {c}
                </span>
              ))}
            </div>
          </div>

          {/* নববর্ষের ঘড়ি-পদক */}
          <div className="nq-sun-wrap relative z-10">
            <div className="relative">
              <div className="nq-sun-ray" />
              <div className="nq-sun text-center">
                <div className="px-6">
                  <p className="font-display text-sm font-bold tracking-wide text-[var(--color-marigold)]">বিদায় ২০২৬ · স্বাগতম</p>
                  <p className="nq-serif text-4xl font-black leading-tight sm:text-5xl">নতুন বছর</p>
                  <p className="nq-serif mt-1 text-6xl font-black leading-none text-[var(--color-marigold)] sm:text-7xl">২০২৭</p>
                  <p className="font-display text-xl font-bold">শুভ নববর্ষ ✦</p>
                </div>
              </div>
            </div>
          </div>
        </div>
        <FireworksArt className="pointer-events-none absolute inset-0 h-full w-full opacity-80" />
      </section>

      {/* ---------- ফিতা ---------- */}
      <div className="nq-marquee" aria-hidden="true">
        <div className="nq-marquee-track">
          {[...RIBBON, ...RIBBON, ...RIBBON, ...RIBBON].map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </div>
      </div>

      {/* ---------- পরবর্তী কুইজ ---------- */}
      {quiz && (
        <section className="nq-paper border-b border-[var(--color-paper-line)]">
          <div className="mx-auto max-w-5xl px-4 py-10 text-center">
            <p className="font-display text-sm font-bold text-[var(--color-redpen)]">পরবর্তী লাইভ কুইজ</p>
            <h2 className="nq-serif mt-1 text-2xl font-extrabold text-[var(--color-ink)] sm:text-3xl">{quiz.title}</h2>
            <p className="mt-1 text-sm text-[var(--color-text)]/75">
              {fmtDateTime(quiz.startAt)} · সময় {bn(quiz.durationMin)} মিনিট · {bn(quiz.questionCount)}টি প্রশ্ন
            </p>
            <Countdown targetMs={quizMs} offset={offset} className="mt-5 justify-center" />
          </div>
        </section>
      )}

      {/* ---------- ফিচার ---------- */}
      <section className="mx-auto max-w-5xl px-4 py-14">
        <h2 className="nq-serif text-center text-3xl font-black text-[var(--color-ink)]">কেন নববর্ষ কুইজ?</h2>
        <p className="mx-auto mt-2 max-w-lg text-center text-sm text-[var(--color-text)]/70">
          বিদায়ী বছরের স্মৃতি ঝালিয়ে নতুন বছরের শুরু-সুষ্ঠু, দ্রুত ও স্বচ্ছ।
        </p>
        <div className="mt-9 grid gap-6 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="nq-feature" style={{ "--accent": f.accent }}>
              <div className="nq-glyph">{f.glyph}</div>
              <h3 className="font-display mt-3 text-xl font-extrabold text-[var(--color-ink)]">{f.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--color-text)]/80">{f.text}</p>
              <span className="nq-feature-bg">{f.bg}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="nq-divider" />

      {/* ---------- ধাপ ---------- */}
      <section className="nq-paper">
        <div className="mx-auto max-w-5xl px-4 py-14">
          <h2 className="nq-serif text-center text-3xl font-black text-[var(--color-ink)]">অংশ নেবেন যেভাবে</h2>
          <div className="nq-steps mt-10">
            {STEPS.map((s, i) => (
              <div key={s.t} className="nq-step">
                <div className="nq-step-num">{bn(i + 1)}</div>
                <h3 className="font-display text-lg font-extrabold text-[var(--color-ink)]">{s.t}</h3>
                <p className="mt-1 text-sm text-[var(--color-text)]/75">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- বিজয়ী কে হবে ---------- */}
      <section className="mx-auto max-w-5xl px-4 py-14">
        <div className="grid items-center gap-6 rounded-3xl border-2 border-[var(--color-ink)] bg-white p-6 shadow-[8px_8px_0_var(--color-marigold)] sm:grid-cols-[auto_1fr] sm:p-8">
          <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-[var(--color-redpen)] text-5xl shadow-[0_0_0_6px_var(--color-marigold)]">🏆</div>
          <div>
            <h2 className="nq-serif text-2xl font-black text-[var(--color-ink)]">কে হবে বিজয়ী?</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-text)]/85">
              যে শিক্ষার্থী <b>সর্বোচ্চ নম্বর</b> পাবে সে-ই বিজয়ী। একাধিক জনের নম্বর সমান হলে যে <b>সবচেয়ে কম সময়ে</b> কুইজ শেষ করেছে
              তাকে পুরস্কৃত করা হবে — আর এই সময় গোনা হবে <b>মিলিসেকেন্ড</b> পর্যন্ত। কুইজ শেষে ফলাফল প্রকাশ করবেন শুধু আয়োজকরা।
            </p>
          </div>
        </div>
      </section>

      {/* ---------- ইতিহাসের পাতা ---------- */}
      <section className="bg-[var(--color-ink)] py-14 text-[var(--color-paper)]">
        <div className="mx-auto max-w-5xl px-4">
          <h2 className="nq-serif text-center text-3xl font-black">২০২৬-এর পাতা থেকে</h2>
          <p className="mt-2 text-center text-sm text-[var(--color-paper)]/70">কার্ডে ট্যাপ করে পড়ুন - কুইজের প্রশ্ন আসবে এই বছরের ঘটনা থেকেই</p>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {FACTS.map((f, i) => (
              <button key={f.year} type="button" className="nq-fact" onClick={() => setOpenFact(openFact === i ? null : i)}>
                <div className="nq-fact-year">{f.year}</div>
                <h3 className="font-display mt-2 text-lg font-extrabold">{f.title}</h3>
                <p className={`mt-1 text-sm leading-relaxed text-[var(--color-paper)]/85 ${openFact === i ? "" : "line-clamp-2"}`}>{f.text}</p>
                <span className="mt-2 block text-xs font-bold text-[var(--color-marigold)]">{openFact === i ? "কম দেখুন ▲" : "আরও পড়ুন ▼"}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- শেষ আহ্বান ---------- */}
      <section className="mx-auto max-w-3xl px-4 py-14 text-center">
        <h2 className="nq-serif text-3xl font-black text-[var(--color-ink)]">নতুন বছরের উৎসবে শামিল হোন</h2>
        <p className="mt-2 text-sm text-[var(--color-text)]/75">মাত্র ৳{bn(fee)} টাকায় নিবন্ধন করে অংশ নিন নববর্ষ কুইজ-২০২৭-এ।</p>
        {closed ? (
                <span className="rounded-xl border-2 border-white/40 px-7 py-3 font-display text-base font-extrabold text-white/80">⏰ নিবন্ধন বন্ধ</span>
              ) : (
                <Link
          to="/register"
          className="mt-6 inline-block rounded-xl bg-[var(--color-redpen)] px-8 py-3 font-display text-base font-extrabold text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-110"
        >
          নিবন্ধন শুরু করুন →
        </Link>
              )}
      </section>
    </div>
  );
}
