import type React from "react"
import Link from "next/link"
import { ArrowRight, Focus, Gauge, Smartphone, Target, Timer, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SiteFooter } from "@/components/site-footer"
import { getT } from "@/lib/i18n/server"
import type { MessageKey } from "@/lib/i18n/translate"

const VALUES: { title: MessageKey; description: MessageKey; icon: React.ElementType; accent: string }[] = [
  {
    title: "about.focusTitle",
    description: "about.focusBody",
    icon: Focus,
    accent: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  },
  {
    title: "about.smartTitle",
    description: "about.smartBody",
    icon: Target,
    accent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  {
    title: "about.examTitle",
    description: "about.examBody",
    icon: Timer,
    accent: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
]

const PRINCIPLES: { icon: React.ElementType; text: MessageKey }[] = [
  { icon: Zap, text: "about.principleFast" },
  { icon: Gauge, text: "about.principleLight" },
  { icon: Smartphone, text: "about.principleDevices" },
]

export default async function AboutUs({ isLoggedIn }: { isLoggedIn: boolean }) {
  const t = await getT()
  return (
    <div className="overflow-x-clip pt-20">
      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            background:
              "radial-gradient(60% 60% at 50% 0%, color-mix(in oklab, var(--brand-from) 16%, transparent), transparent 70%)",
          }}
        />
        <div className="mx-auto max-w-3xl px-4 pt-14 pb-16 text-center sm:px-6 sm:pt-20">
          <p className="mb-4 text-sm font-semibold tracking-wide text-primary uppercase">{t("about.eyebrow")}</p>
          <h1 className="animate-in text-[clamp(2rem,3.5vw+1rem,3.5rem)] leading-tight font-extrabold tracking-tight text-balance slide-in-from-bottom-2 duration-500 motion-reduce:animate-none">
            {t("about.title")}
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base text-pretty text-muted-foreground sm:text-lg">
            {t("about.intro")}
          </p>
          <Button asChild size="lg" className="mt-8 h-12 rounded-full px-7 text-base">
            <Link href={isLoggedIn ? "/mcqs" : "/register"}>
              {isLoggedIn ? t("landing.openDashboard") : t("about.startPracticing")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div className="grid gap-4 md:grid-cols-3">
          {VALUES.map((item) => (
            <article key={item.title} className="rounded-2xl border bg-card p-6">
              <span className={`mb-4 inline-flex size-11 items-center justify-center rounded-xl ${item.accent}`}>
                <item.icon className="size-5" aria-hidden="true" />
              </span>
              <h2 className="text-lg font-semibold">{t(item.title)}</h2>
              <p className="mt-2 text-sm leading-relaxed text-pretty text-muted-foreground">{t(item.description)}</p>
            </article>
          ))}
        </div>

        <div className="mt-12 grid gap-8 rounded-2xl border bg-card p-6 sm:p-10 lg:grid-cols-[1fr_1.2fr] lg:items-center">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{t("about.whyTitle")}</h2>
            <p className="mt-3 text-pretty text-muted-foreground">{t("about.whyBody")}</p>
          </div>
          <ul className="space-y-4">
            {PRINCIPLES.map((point) => (
              <li key={point.text} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <point.icon className="size-4" aria-hidden="true" />
                </span>
                <span className="text-pretty">{t(point.text)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <SiteFooter isLoggedIn={isLoggedIn} />
    </div>
  )
}
