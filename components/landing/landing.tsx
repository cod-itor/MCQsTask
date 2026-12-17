import type React from "react"
import Link from "next/link"
import {
  ArrowRight,
  BookOpen,
  Check,
  FolderTree,
  Headphones,
  Keyboard,
  ListChecks,
  RotateCcw,
  Sparkles,
  Timer,
  Upload,
  Zap,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { SiteFooter } from "@/components/site-footer"
import { LandingEffects } from "./landing-effects"
import { cn } from "@/lib/utils"
import { getT } from "@/lib/i18n/server"
import type { MessageKey, TFunction } from "@/lib/i18n/translate"

/* ---------------------------------------------------------------------------
   The fastiMQ landing page. Server-rendered: the hero text and preview are in
   the HTML and paint immediately. Motion is CSS only (see globals.css).
   --------------------------------------------------------------------------- */

const MODES: { label: MessageKey; icon: React.ElementType; tone: string }[] = [
  { label: "landing.modeMcq", icon: ListChecks, tone: "text-blue-600 dark:text-blue-400" },
  { label: "landing.modeReading", icon: BookOpen, tone: "text-emerald-600 dark:text-emerald-400" },
  { label: "landing.modeListening", icon: Headphones, tone: "text-violet-600 dark:text-violet-400" },
  { label: "landing.modeExams", icon: Timer, tone: "text-amber-600 dark:text-amber-400" },
  { label: "landing.modeFlashcards", icon: RotateCcw, tone: "text-sky-600 dark:text-sky-400" },
]

const FEATURES: {
  title: MessageKey
  description: MessageKey
  icon: React.ElementType
  accent: string
  className?: string
}[] = [
  {
    title: "landing.featureMcqTitle",
    description: "landing.featureMcqBody",
    icon: ListChecks,
    accent: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    className: "md:col-span-2",
  },
  {
    title: "landing.featureExamTitle",
    description: "landing.featureExamBody",
    icon: Timer,
    accent: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  {
    title: "landing.featureReadingTitle",
    description: "landing.featureReadingBody",
    icon: BookOpen,
    accent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  {
    title: "landing.featureListeningTitle",
    description: "landing.featureListeningBody",
    icon: Headphones,
    accent: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    className: "md:col-span-2",
  },
  {
    title: "landing.featureAiTitle",
    description: "landing.featureAiBody",
    icon: Sparkles,
    accent: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
    className: "md:col-span-2",
  },
  {
    title: "landing.featureSubjectsTitle",
    description: "landing.featureSubjectsBody",
    icon: FolderTree,
    accent: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  },
]

const STEPS: { title: MessageKey; description: MessageKey; icon: React.ElementType }[] = [
  {
    title: "landing.step1Title",
    description: "landing.step1Body",
    icon: FolderTree,
  },
  {
    title: "landing.step2Title",
    description: "landing.step2Body",
    icon: Upload,
  },
  {
    title: "landing.step3Title",
    description: "landing.step3Body",
    icon: Zap,
  },
]

const EXAM_POINTS: { icon: React.ElementType; text: MessageKey }[] = [
  { icon: Timer, text: "landing.examPoint1" },
  { icon: Keyboard, text: "landing.examPoint2" },
  { icon: Check, text: "landing.examPoint3" },
  { icon: RotateCcw, text: "landing.examPoint4" },
]

const PERKS: MessageKey[] = ["landing.perkFree", "landing.perkDevices", "landing.featureAiTitle"]

function SectionHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="reveal mx-auto max-w-2xl text-center">
      <p className="mb-3 text-sm font-semibold tracking-wide text-primary uppercase">{eyebrow}</p>
      <h2 className="text-[clamp(1.75rem,2.5vw+1rem,2.75rem)] leading-tight font-bold tracking-tight text-balance">
        {title}
      </h2>
      <p className="mt-4 text-base text-pretty text-muted-foreground sm:text-lg">{description}</p>
    </div>
  )
}

/** A static preview of a practice question (decorative). */
function PracticePreview({ t }: { t: TFunction }) {
  const options = [
    { letter: "A", text: t("landing.previewOptionA") },
    { letter: "B", text: t("landing.previewOptionB"), correct: true },
    { letter: "C", text: t("landing.previewOptionC") },
    { letter: "D", text: t("landing.previewOptionD") },
  ]
  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none" role="img" aria-label={t("landing.previewLabel")}>
      <div aria-hidden="true" className="relative rounded-2xl border bg-card p-4 shadow-2xl shadow-slate-900/10 sm:p-6 dark:shadow-black/40">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-red-400/80" />
            <span className="size-2.5 rounded-full bg-amber-400/80" />
            <span className="size-2.5 rounded-full bg-emerald-400/80" />
          </div>
          <span className="truncate text-xs text-muted-foreground">{t("landing.previewTopic")}</span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2.5 py-1 font-mono text-xs font-medium">
            <Timer className="size-3" /> 12:48
          </span>
        </div>
        <div className="mb-1 flex justify-between text-xs text-muted-foreground">
          <span>{t("landing.previewProgress", { current: 4, total: 20 })}</span>
          <span>20%</span>
        </div>
        <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-secondary">
          <div className="h-full w-1/5 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600" />
        </div>
        <p className="mb-4 text-base font-semibold sm:text-lg">{t("landing.previewQuestion")}</p>
        <div className="space-y-2.5">
          {options.map((option) => (
            <div
              key={option.letter}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm",
                option.correct && "border-emerald-500/60 bg-emerald-500/10"
              )}
            >
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary text-xs font-semibold",
                  option.correct && "bg-emerald-600 text-white"
                )}
              >
                {option.correct ? <Check className="size-4" /> : option.letter}
              </span>
              <span className="flex-1">{option.text}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">
          <p className="font-semibold text-emerald-700 dark:text-emerald-300">{t("landing.previewCorrect")}</p>
          <p className="mt-0.5 text-muted-foreground">{t("landing.previewExplanation")}</p>
        </div>
      </div>

      {/* Supporting cards: short entrance only, hidden on the smallest screens. */}
      <div
        aria-hidden="true"
        className="absolute top-[46%] -right-3 hidden animate-in rounded-xl border bg-card px-3 py-2 shadow-lg fade-in slide-in-from-bottom-2 duration-300 delay-200 fill-mode-both sm:block lg:-right-10 motion-reduce:animate-none"
      >
        <p className="flex items-center gap-1.5 text-xs font-medium text-violet-600 dark:text-violet-400">
          <Headphones className="size-3.5" /> {t("landing.modeListening")}
        </p>
        <p className="text-sm font-semibold">Benevolent</p>
      </div>
      <div
        aria-hidden="true"
        className="absolute -bottom-6 -left-3 hidden animate-in items-center gap-3 rounded-xl border bg-card px-3 py-2.5 shadow-lg fade-in slide-in-from-bottom-2 duration-300 delay-300 fill-mode-both sm:flex lg:-left-10 motion-reduce:animate-none"
      >
        <span
          className="flex size-10 items-center justify-center rounded-full text-xs font-bold"
          style={{ background: "conic-gradient(oklch(0.696 0.17 162.48) 92%, var(--secondary) 0)" }}
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-card">92%</span>
        </span>
        <span>
          <span className="block text-xs text-muted-foreground">{t("landing.previewExamScore")}</span>
          <span className="block text-sm font-semibold">{t("landing.previewCorrectCount", { correct: 46, total: 50 })}</span>
        </span>
      </div>
    </div>
  )
}

/** A static preview of exam results (decorative). */
function ResultsPreview({ t }: { t: TFunction }) {
  return (
    <div className="reveal rounded-2xl border bg-card p-5 shadow-xl shadow-slate-900/5 sm:p-6 dark:shadow-black/30" role="img" aria-label={t("landing.resultsLabel", { score: 88 })}>
      <div aria-hidden="true">
        <div className="flex items-center gap-5">
          <span
            className="flex size-24 shrink-0 items-center justify-center rounded-full"
            style={{ background: "conic-gradient(var(--primary) 88%, var(--secondary) 0)" }}
          >
            <span className="flex size-[4.75rem] flex-col items-center justify-center rounded-full bg-card">
              <span className="text-2xl font-bold">88%</span>
              <span className="text-[10px] text-muted-foreground uppercase">{t("landing.resultsScore")}</span>
            </span>
          </span>
          <div className="grid flex-1 grid-cols-3 gap-2 text-center">
            {[
              { label: t("landing.resultsCorrect"), value: "22", tone: "text-emerald-600 dark:text-emerald-400" },
              { label: t("landing.resultsWrong"), value: "3", tone: "text-red-600 dark:text-red-400" },
              { label: t("landing.resultsMinutes"), value: "18", tone: "text-blue-600 dark:text-blue-400" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl bg-secondary/70 px-2 py-3">
                <p className={cn("text-xl font-bold", stat.tone)}>{stat.value}</p>
                <p className="text-xs text-muted-foreground">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-5 space-y-2">
          {[
            { q: `Q7 · ${t("landing.resultsRow1")}`, ok: true },
            { q: `Q12 · ${t("landing.resultsRow2")}`, ok: true },
            { q: `Q15 · ${t("landing.resultsRow3")}`, ok: false },
          ].map((row) => (
            <div key={row.q} className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
              <span
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  row.ok ? "bg-emerald-500" : "bg-red-500"
                )}
              />
              <span className="truncate">{row.q}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export async function Landing({ isLoggedIn }: { isLoggedIn: boolean }) {
  const t = await getT()
  const primaryCta = isLoggedIn
    ? { href: "/mcqs", label: t("landing.openDashboard") }
    : { href: "/register", label: t("landing.getStartedFree") }

  return (
    <div className="overflow-x-clip">
      <LandingEffects />

      {/* Hero */}
      <section data-hero className="relative isolate overflow-hidden pt-20">
        <div aria-hidden="true" className="hero-aurora pointer-events-none absolute -inset-[10%] -z-10" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,#000_40%,transparent_100%)] bg-[size:48px_48px] opacity-60"
        />
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 pt-10 pb-20 sm:px-6 sm:pt-16 lg:grid-cols-[1.15fr_1fr] lg:gap-10 lg:pt-20 lg:pb-28">
          <div className="text-center lg:text-left">
            <p className="mb-5 inline-flex animate-in items-center gap-2 rounded-full border bg-card/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm fade-in duration-300 motion-reduce:animate-none sm:text-sm">
              <Zap className="size-3.5 text-primary" aria-hidden="true" />
              {t("landing.heroBadge")}
            </p>
            {/* The headline slides in without fading, so it's visible from the first paint. */}
            <h1 className="animate-in text-[clamp(2.4rem,4.2vw+1rem,4.25rem)] leading-[1.05] font-extrabold tracking-tight text-balance slide-in-from-bottom-3 duration-500 motion-reduce:animate-none">
              {t("landing.heroTitleLead")}{" "}
              <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 bg-clip-text text-transparent dark:from-blue-400 dark:via-indigo-400 dark:to-violet-400">
                {t("landing.heroTitleAccent")}
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl animate-in text-base text-pretty text-muted-foreground fade-in slide-in-from-bottom-2 duration-300 delay-100 fill-mode-both sm:text-lg lg:mx-0 motion-reduce:animate-none">
              {t("landing.heroBody")}
            </p>
            <div className="mt-8 flex animate-in flex-col items-stretch justify-center gap-3 fade-in slide-in-from-bottom-2 duration-300 delay-150 fill-mode-both sm:flex-row sm:items-center lg:justify-start motion-reduce:animate-none">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full px-7 text-base shadow-lg shadow-blue-600/25 transition-transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <Link href={primaryCta.href}>
                  {primaryCta.label}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-12 rounded-full px-7 text-base transition-transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <Link href="#how-it-works">{t("landing.seeHow")}</Link>
              </Button>
            </div>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground lg:justify-start">
              {PERKS.map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Check className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  {t(item)}
                </li>
              ))}
            </ul>
          </div>

          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 delay-100 fill-mode-both motion-reduce:animate-none">
            <PracticePreview t={t} />
          </div>
        </div>
      </section>

      {/* Practice modes */}
      <section aria-label={t("landing.modesLabel")} className="border-y bg-card/50">
        <ul className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4 py-6 sm:px-6">
          {MODES.map((mode, i) => (
            <li
              key={mode.label}
              className="reveal flex items-center gap-2 text-sm font-medium"
              style={{ "--i": i } as React.CSSProperties}
            >
              <mode.icon className={cn("size-5", mode.tone)} aria-hidden="true" />
              {t(mode.label)}
            </li>
          ))}
        </ul>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <SectionHeading
          eyebrow={t("landing.featuresEyebrow")}
          title={t("landing.featuresTitle")}
          description={t("landing.featuresBody")}
        />
        <div className="mt-12 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {FEATURES.map((feature, i) => (
            <article
              key={feature.title}
              className={cn(
                "reveal group rounded-2xl border bg-card p-6 transition-transform duration-200 hover:-translate-y-1 motion-reduce:transition-none",
                feature.className
              )}
              style={{ "--i": i % 3 } as React.CSSProperties}
            >
              <span className={cn("mb-4 inline-flex size-11 items-center justify-center rounded-xl", feature.accent)}>
                <feature.icon className="size-5" aria-hidden="true" />
              </span>
              <h3 className="text-lg font-semibold">{t(feature.title)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-pretty text-muted-foreground">{t(feature.description)}</p>
            </article>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="border-y bg-card/50">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <SectionHeading
            eyebrow={t("landing.howEyebrow")}
            title={t("landing.howTitle")}
            description={t("landing.howBody")}
          />
          <ol className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                className="reveal relative rounded-2xl border bg-background p-6"
                style={{ "--i": i } as React.CSSProperties}
              >
                <div className="mb-4 flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-sm font-bold text-white">
                    {i + 1}
                  </span>
                  <step.icon className="size-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-semibold">{t(step.title)}</h3>
                <p className="mt-2 text-sm text-pretty text-muted-foreground">{t(step.description)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Exam preview */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-2">
        <div className="reveal">
          <p className="mb-3 text-sm font-semibold tracking-wide text-primary uppercase">{t("landing.examEyebrow")}</p>
          <h2 className="text-[clamp(1.75rem,2.5vw+1rem,2.75rem)] leading-tight font-bold tracking-tight text-balance">
            {t("landing.examTitle")}
          </h2>
          <ul className="mt-8 space-y-4">
            {EXAM_POINTS.map((point) => (
              <li key={point.text} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <point.icon className="size-4" aria-hidden="true" />
                </span>
                <span className="text-pretty text-muted-foreground">{t(point.text)}</span>
              </li>
            ))}
          </ul>
        </div>
        <ResultsPreview t={t} />
      </section>

      {/* Call to action */}
      <section className="px-4 pb-20 sm:px-6 sm:pb-28">
        <div className="reveal relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 px-6 py-14 text-center text-white shadow-xl sm:px-12 sm:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgb(255_255_255/0.18),transparent_70%)]"
          />
          <h2 className="relative text-[clamp(1.75rem,2.5vw+1rem,2.75rem)] leading-tight font-bold tracking-tight text-balance">
            {t("landing.ctaTitle")}
          </h2>
          <p className="relative mx-auto mt-4 max-w-xl text-base text-pretty text-blue-100 sm:text-lg">
            {isLoggedIn ? t("landing.ctaBodyLoggedIn") : t("landing.ctaBody")}
          </p>
          <div className="relative mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Button
              asChild
              size="lg"
              className="h-12 rounded-full bg-white px-7 text-base text-blue-700 transition-transform hover:-translate-y-0.5 hover:bg-white/90 active:translate-y-0"
            >
              <Link href={primaryCta.href}>
                {primaryCta.label}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            {!isLoggedIn ? (
              <Button
                asChild
                size="lg"
                variant="ghost"
                className="h-12 rounded-full px-7 text-base text-white hover:bg-white/10 hover:text-white"
              >
                <Link href="/login">{t("landing.haveAccount")}</Link>
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      <SiteFooter isLoggedIn={isLoggedIn} />
    </div>
  )
}
