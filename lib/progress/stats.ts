// Progress statistics, computed in the browser so "days" follow the user's own time zone.

export type AttemptMode = "practice" | "exam" | "reading" | "listening" | "review"

export interface AttemptSummary {
  id: string
  mode: AttemptMode | string
  score: number
  total: number
  durationMs: number
  setTitle: string
  subjectId: string | null
  subjectName: string
  createdAt: string | number | Date
}

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function previousDay(date: Date): Date {
  const prev = new Date(date)
  prev.setDate(prev.getDate() - 1)
  return prev
}

/**
 * Consecutive days with at least one attempt, ending today. If there's no
 * attempt today yet, a streak that ended yesterday still counts (it isn't broken
 * until the day is over).
 */
export function computeStreak(dates: (string | number | Date)[], now: Date = new Date()): number {
  const days = new Set(dates.map((d) => dayKey(new Date(d))))
  let cursor = new Date(now)
  if (!days.has(dayKey(cursor))) cursor = previousDay(cursor)
  let streak = 0
  while (days.has(dayKey(cursor))) {
    streak++
    cursor = previousDay(cursor)
  }
  return streak
}

export function percent(score: number, total: number): number {
  return total > 0 ? Math.round((score / total) * 100) : 0
}

export interface SubjectAccuracy {
  key: string
  subjectName: string
  correct: number
  total: number
  accuracy: number // 0-100
  weak: boolean
}

/** Below this accuracy (with enough answers) a subject is flagged as weak. */
export const WEAK_ACCURACY = 60
export const WEAK_MIN_ANSWERS = 5

/** Accuracy per subject, weakest first. Review sessions mix subjects, so they're left out. */
export function accuracyBySubject(attempts: AttemptSummary[]): SubjectAccuracy[] {
  const groups = new Map<string, SubjectAccuracy>()
  for (const attempt of attempts) {
    if (attempt.mode === "review" || attempt.total <= 0) continue
    const key = attempt.subjectId ?? `name:${attempt.subjectName}`
    const group = groups.get(key) ?? {
      key,
      subjectName: attempt.subjectName,
      correct: 0,
      total: 0,
      accuracy: 0,
      weak: false,
    }
    group.correct += attempt.score
    group.total += attempt.total
    groups.set(key, group)
  }
  return [...groups.values()]
    .map((g) => {
      const accuracy = percent(g.correct, g.total)
      return { ...g, accuracy, weak: g.total >= WEAK_MIN_ANSWERS && accuracy < WEAK_ACCURACY }
    })
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total)
}

export interface ScorePoint {
  id: string
  date: number
  label: string
  percent: number
  mode: string
  setTitle: string
}

/** Score history, oldest first (for the chart). */
export function scoreHistory(attempts: AttemptSummary[], limit = 30): ScorePoint[] {
  return attempts
    .filter((a) => a.total > 0)
    .map((a) => ({ a, date: new Date(a.createdAt).getTime() }))
    .sort((x, y) => x.date - y.date)
    .slice(-limit)
    .map(({ a, date }) => ({
      id: a.id,
      date,
      label: new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      percent: percent(a.score, a.total),
      mode: a.mode,
      setTitle: a.setTitle,
    }))
}

export function overallAccuracy(attempts: AttemptSummary[]): number {
  let score = 0
  let total = 0
  for (const a of attempts) {
    score += a.score
    total += a.total
  }
  return percent(score, total)
}
