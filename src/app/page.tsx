import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  Heart,
  Download,
  Smartphone,
  BookMarked,
  CalendarDays,
  ListChecks,
  Sprout,
} from "lucide-react";
import { SeedMascot } from "@/components/reflections/PeaceDecor";
import { SunDoodle, CloudDoodle } from "@/components/home/HomeDecor";
import { Tour } from "@/components/home/Tour";

const features = [
  {
    name: "2027 Planner",
    href: "/year",
    Icon: BookMarked,
    color: "bg-[#eee5fc] text-[#67459b]",
    detail: "Upload a syllabus, review deadlines and track your goals.",
  },
  {
    name: "Calendar",
    href: "/calendar",
    Icon: CalendarDays,
    color: "bg-[#d9f1fa] text-[#136088]",
    detail: "See classes, duty shifts and assignments on the same day.",
  },
  {
    name: "Tasks",
    href: "/tasks",
    Icon: ListChecks,
    color: "bg-[#ffe8be] text-[#875009]",
    detail: "Pick a day, plan your work and start a focus session.",
  },
  {
    name: "Reflections",
    href: "/reflections",
    Icon: Sprout,
    color: "bg-[#e4efcc] text-[#44640b]",
    detail: "Check in with yourself and look back on your week.",
  },
];

const MARKER = { fontFamily: "var(--font-fredoka), ui-rounded, system-ui, sans-serif" } as const;

export default function HomePage() {
  return (
    <div className="home-landing peace-surface font-marker relative overflow-x-clip">
      {/* ---- HERO (Scene 0) ---- */}
      <header className="relative z-30 px-4 md:px-8 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-y-2 max-w-6xl mx-auto">
        <div className="flex items-center gap-2.5">
          <SeedMascot className="w-9 h-9" />
          <span className="text-lg font-bold tracking-tight" style={MARKER}>
            Leadership OS
          </span>
        </div>
        <nav aria-label="Account" className="flex items-center gap-2 md:gap-3">
          <Link
            prefetch={false}
            href="/download"
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full text-sm font-semibold text-black/70 hover:text-black hover:bg-black/[0.04] transition-colors"
            style={MARKER}
          >
            <Download className="w-4 h-4" /> Download
          </Link>
          <Link
            prefetch={false}
            href="/login"
            className="inline-flex items-center min-h-[44px] px-4 rounded-full text-sm font-semibold text-black/70 hover:text-black hover:bg-black/[0.04] transition-colors"
            style={MARKER}
          >
            Sign In
          </Link>

          <Link
            prefetch={false}
            href="/login"
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-full text-sm font-semibold text-black shadow-md transition-[filter] hover:brightness-105 bg-[#FFB400]"
          >
            Get Started <ArrowRight className="w-4 h-4" />
          </Link>
        </nav>
      </header>

      <main>
        <section className="relative z-10 min-h-[calc(100svh-4.25rem)] pt-8 pb-12 flex flex-col items-center justify-center text-center px-4">
          {/* soft clouds behind hero */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <CloudDoodle className="absolute top-[16%] left-[6%] w-24 md:w-36 opacity-70 animate-soft-bob" />
            <CloudDoodle className="absolute top-[26%] right-[8%] w-20 md:w-28 opacity-60 animate-soft-bob" />
          </div>

          <div className="w-24 md:w-36">
            <SunDoodle className="w-full animate-soft-bob" />
          </div>

          <div className="relative z-10">
            <p className="mt-5 text-lg text-black/60" style={MARKER}>
              hi! welcome to
            </p>
            <h1
              className="text-[clamp(2.35rem,11vw,6rem)] text-balance font-bold tracking-tight leading-[1.02] mt-1"
              style={MARKER}
            >
              your leadership,
              <br />
              <span className="text-[#527d00]">a happy little home.</span>
            </h1>
            <p className="mt-5 text-base md:text-xl text-black/70 max-w-lg mx-auto leading-relaxed text-pretty">
              Plan your classes, assignments and campus life in one place. Sign in on any device to
              pick up where you left off.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                prefetch={false}
                href="/login"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-8 py-3 rounded-full text-black font-semibold shadow-md transition-[filter] hover:brightness-105 bg-[#7FB800]"
              >
                Get Started <ArrowRight className="w-5 h-5" />
              </Link>
            </div>
          </div>

          <a
            href="#features"
            className="mt-6 inline-flex items-center gap-2 px-4 min-h-11 font-semibold text-black/70 hover:text-black"
          >
            Explore features <ArrowDown className="w-4 h-4" aria-hidden="true" />
          </a>
        </section>

        <section
          id="features"
          aria-labelledby="features-heading"
          className="relative mx-auto max-w-5xl px-4 sm:px-8 pt-10"
        >
          <h2 id="features-heading" className="text-center text-3xl md:text-5xl font-bold mb-7">
            Your week at a glance
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">
            {features.map(({ name, href, Icon, color, detail }) => (
              <Link
                prefetch={false}
                key={href}
                href={href}
                className="group flex gap-4 p-5 sm:p-6 rounded-3xl bg-white border border-black/10 shadow-sm hover:border-black/25"
              >
                <span
                  className={`grid place-items-center size-12 sm:size-14 shrink-0 rounded-2xl -rotate-3 ${color}`}
                >
                  <Icon className="size-6 sm:size-7" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-xl font-bold flex items-center justify-between gap-1">
                    {name}
                    <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                  </h3>
                  <p className="mt-1 text-black/70">{detail}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
        <Tour />

        {/* ---- CTA (Scene 5) ---- */}
        <section className="relative z-10 px-5 md:px-8 pt-10 pb-12 max-w-6xl mx-auto">
          <div className="relative overflow-hidden rounded-[2rem] bg-white border border-black/5 shadow-sm px-6 py-14 md:py-16 text-center max-w-2xl mx-auto">
            <div
              className="absolute inset-0 opacity-[0.06] pointer-events-none bg-gradient-to-br from-[#FFB400] to-[#7FB800]"
              aria-hidden="true"
            />
            <div className="relative">
              <SeedMascot className="w-16 h-16 mx-auto mb-4 animate-soft-bob" />
              <h2 className="text-3xl md:text-4xl font-bold" style={MARKER}>
                Ready to grow, one day at a time?
              </h2>
              <p className="mt-3 text-black/60 max-w-md mx-auto">
                Join student leaders who use Leadership OS to plan events, build community, and make
                a real impact on campus.
              </p>

              <Link
                prefetch={false}
                href="/login"
                className="mt-7 inline-flex items-center justify-center gap-2 min-h-[44px] px-8 py-3 rounded-full text-black font-semibold shadow-md transition-[filter] hover:brightness-105 bg-[#FFB400]"
              >
                Get Started — it&apos;s free <ArrowRight className="w-5 h-5" />
              </Link>
            </div>
          </div>
        </section>

        {/* ---- Download the app ---- */}
        <section id="download" className="relative z-10 px-5 md:px-8 pb-24 max-w-6xl mx-auto">
          <div className="relative overflow-hidden rounded-[2rem] bg-[#5BC0EB]/10 border border-[#5BC0EB]/20 px-6 py-12 md:py-14 max-w-3xl mx-auto">
            <div className="flex flex-col md:flex-row items-center gap-6 md:gap-10 text-center md:text-left">
              <span className="inline-flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-white shadow-sm">
                <Smartphone className="h-10 w-10 text-[#2792c0]" />
              </span>
              <div className="flex-1">
                <span className="inline-block text-xs font-bold uppercase tracking-wide text-[#15698e] bg-white/70 rounded-full px-3 py-1">
                  Free · No app store
                </span>
                <h2 className="mt-3 text-3xl md:text-4xl font-bold" style={MARKER}>
                  Take it with you
                </h2>
                <p className="mt-2 text-black/60 max-w-md mx-auto md:mx-0">
                  Add Leadership OS to your phone&apos;s home screen for a full-screen app — no
                  download, works on iPhone &amp; Android.
                </p>

                <Link
                  prefetch={false}
                  href="/download"
                  className="mt-6 inline-flex items-center justify-center gap-2 min-h-[44px] px-7 py-3 rounded-full text-black font-semibold shadow-md transition-[filter] hover:brightness-105 bg-[#5BC0EB]"
                >
                  <Download className="w-5 h-5" /> Get the app
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      {/* ---- Footer ---- */}
      <footer className="relative z-10 border-t border-black/[0.06] py-8 px-5 md:px-8">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <SeedMascot className="w-6 h-6" />
            <span className="text-sm text-black/60">&copy; 2026 Leadership OS</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
            <Link
              prefetch={false}
              href="/download"
              className="text-sm text-black/60 hover:text-black transition-colors"
            >
              Download app
            </Link>
            <Link
              prefetch={false}
              href="/privacy"
              className="text-sm text-black/60 hover:text-black transition-colors"
            >
              Privacy
            </Link>
            <Link
              prefetch={false}
              href="/terms"
              className="text-sm text-black/60 hover:text-black transition-colors"
            >
              Terms
            </Link>
            <a
              href="mailto:studentleadershipdashboard@gmail.com"
              className="inline-flex items-center gap-1 text-sm text-black/60 hover:text-black transition-colors"
            >
              <Heart className="w-3.5 h-3.5" aria-hidden="true" /> Contact
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
