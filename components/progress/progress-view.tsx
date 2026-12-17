"use client"

import Link from "next/link"
import { useMemo, useSyncExternalStore } from "react"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AlertTriangle, BarChart3, Flame, RotateCcw, Target, Trophy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n/client"
import type { MessageKey } from "@/lib/i18n/translate"
import {
  accuracyBySubject,
  computeStreak,
  overallAccuracy,
  percent,
  scoreHistory,
  type AttemptSummary,
} from "@/lib/progress/stats"
import { cn } from "@/lib/utils"

const MODE_KEYS: Record<string, MessageKey> = {
  practice: "progress.mode.practice",
  exam: "progress.mode.exam",
  reading: "progress.mode.reading",
  listening: "progress.mode.listening",
  review: "progress.mode.review",
}

const emptySubscribe = () => () => {}

function formatDuration(ms: number): string {
  const totalSeconds = Math.round(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return minutes > 0 ? `${minutes}m ${String(seconds).padStart(2, "0")}s` : `${seconds}s`
}

export function ProgressView({ attempts, dueCount }: { attempts: AttemptSummary[]; dueCount: number }) {
  const t = useT()
  // Days and dates use the browser's time zone, so compute them only after hydration.
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false)

  const stats = useMemo(
    () => ({
      streak: computeStreak(attempts.map((a) => a.createdAt)),
      accuracy: overallAccuracy(attempts),
      subjects: accuracyBySubject(attempts),
      history: scoreHistory(attempts),
    }),
    [attempts]
  )

  if (attempts.length === 0) {
    return (
      <div className="min-h-screen pt-24 md:pt-20">
        <div className="mx-auto w-full max-w-md px-4 py-10">
          <div className="rounded-2xl border border-dashed bg-card p-8 text-center">
            <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <BarChart3 className="size-7" aria-hidden="true" />
            </span>
            <h1 className="text-xl font-semibold">{t("progress.empty.title")}</h1>
            <p className="mt-2 mb-6 text-sm text-pretty text-muted-foreground">{t("progress.empty.body")}</p>
            <Button asChild className="h-11 rounded-full px-6">
              <Link href="/mcqs">{t("progress.empty.cta")}</Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const tiles = [
    { icon: Flame, label: t("progress.streak"), value: isClient ? t("progress.days", { count: stats.streak }) : "–", tone: "text-orange-600 dark:text-orange-400 bg-orange-500/10" },
    { icon: Target, label: t("progress.accuracy"), value: `${stats.accuracy}%`, tone: "text-blue-600 dark:text-blue-400 bg-blue-500/10" },
    { icon: Trophy, label: t("progress.sessions"), value: String(attempts.length), tone: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10" },
    { icon: RotateCcw, label: t("progress.dueReviews"), value: String(dueCount), tone: "text-violet-600 dark:text-violet-400 bg-violet-500/10" },
  ]

  return (
    <div className="min-h-screen pt-24 md:pt-20">
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:py-10">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-[clamp(1.75rem,2vw+1rem,2.5rem)] leading-tight font-bold tracking-tight">{t("progress.title")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t("progress.subtitle")}</p>
          </div>
          {dueCount > 0 && (
            <Button asChild className="h-11 self-start rounded-full px-6 sm:self-auto">
              <Link href="/review">{t("review.start", { count: dueCount })}</Link>
            </Button>
          )}
        </div>

        <section aria-label={t("progress.summary")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.label} className="rounded-2xl border bg-card p-4">
              <span className={cn("mb-3 flex size-9 items-center justify-center rounded-xl", tile.tone)}>
                <tile.icon className="size-5" aria-hidden="true" />
              </span>
              <p className="text-xs font-medium text-muted-foreground">{tile.label}</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums">{tile.value}</p>
            </div>
          ))}
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          <section className="rounded-2xl border bg-card p-4 sm:p-5 lg:col-span-3">
            <h2 className="text-base font-semibold">{t("progress.history")}</h2>
            <p className="mb-4 text-xs text-muted-foreground">{t("progress.historyHint")}</p>
            <div className="h-56 w-full sm:h-64" role="img" aria-label={t("progress.historyAria")}>
              {isClient && (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stats.history} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-primary, #2563eb)" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="var(--color-primary, #2563eb)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" strokeOpacity={0.1} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} minTickGap={16} stroke="currentColor" strokeOpacity={0.6} />
                    <YAxis domain={[0, 100]} tickLine={false} axisLine={false} fontSize={12} width={44} tickFormatter={(v) => `${v}%`} stroke="currentColor" strokeOpacity={0.6} />
                    <Tooltip
                      formatter={(value) => [`${value}%`, t("progress.score")]}
                      labelFormatter={(_, payload) => {
                        const point = payload?.[0]?.payload as { setTitle?: string; mode?: string } | undefined
                        return point ? `${point.setTitle ?? ""} · ${MODE_KEYS[point.mode ?? ""] ? t(MODE_KEYS[point.mode!]) : point.mode}` : ""
                      }}
                      contentStyle={{ borderRadius: 12, fontSize: 12, background: "var(--popover)", color: "var(--popover-foreground)", border: "1px solid var(--border)" }}
                    />
                    <Area type="monotone" dataKey="percent" stroke="var(--color-primary, #2563eb)" strokeWidth={2} fill="url(#scoreFill)" dot={{ r: 3 }} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>

          <section className="rounded-2xl border bg-card p-4 sm:p-5 lg:col-span-2">
            <h2 className="text-base font-semibold">{t("progress.bySubject")}</h2>
            <p className="mb-4 text-xs text-muted-foreground">{t("progress.bySubjectHint")}</p>
            {stats.subjects.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("progress.noSubjectData")}</p>
            ) : (
              <ul className="space-y-3">
                {stats.subjects.map((s) => (
                  <li key={s.key}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                      <span className="flex min-w-0 items-center gap-1.5 font-medium">
                        {s.weak && <AlertTriangle className="size-4 shrink-0 text-amber-500" aria-hidden="true" />}
                        <span className="truncate">{s.subjectName}</span>
                        {s.weak && (
                          <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                            {t("progress.weak")}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {s.accuracy}% · {t("progress.answers", { count: s.total })}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                      <div
                        className={cn("h-full rounded-full", s.weak ? "bg-amber-500" : "bg-emerald-500")}
                        style={{ width: `${Math.max(2, s.accuracy)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section className="mt-6 rounded-2xl border bg-card p-4 sm:p-5">
          <h2 className="mb-3 text-base font-semibold">{t("progress.recent")}</h2>
          <ul className="divide-y">
            {attempts.slice(0, 10).map((a) => {
              const pct = percent(a.score, a.total)
              return (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <span
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold tabular-nums",
                      pct >= 80 ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : pct >= 60 ? "bg-blue-500/10 text-blue-700 dark:text-blue-300" : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    )}
                  >
                    {pct}%
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.setTitle}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {MODE_KEYS[a.mode] ? t(MODE_KEYS[a.mode]) : a.mode}{a.mode === "review" ? "" : ` · ${a.subjectName}`} · {a.score}/{a.total} · {formatDuration(a.durationMs)}
                    </span>
                  </span>
                  <time className="shrink-0 text-xs text-muted-foreground" dateTime={new Date(a.createdAt).toISOString()}>
                    {isClient ? new Date(a.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : ""}
                  </time>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}
