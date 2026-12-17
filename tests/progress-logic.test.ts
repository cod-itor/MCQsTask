import { describe, expect, it } from "vitest"
import { lapseReview, MIN_EASE, newReviewSchedule, RELEARN_DELAY_MS, scheduleReview } from "@/lib/progress/sm2"
import { accuracyBySubject, computeStreak, dayKey, scoreHistory, type AttemptSummary } from "@/lib/progress/stats"
import { generateSlug, isValidSlug, MIN_SLUG_LENGTH, SLUG_LENGTH } from "@/lib/share/slug"
import { ensureQuestionIds } from "@/lib/question-ids"

const DAY = 24 * 60 * 60 * 1000
const now = new Date(2026, 11, 17, 12, 0, 0)

describe("SM-2 schedule", () => {
  it("makes a new mistake due right away", () => {
    const s = newReviewSchedule(now)
    expect(s.dueAt.getTime()).toBe(now.getTime())
    expect(s.lapses).toBe(1)
    expect(s.ease).toBe(2.5)
  })

  it("pushes correct answers out 1, 6, then interval × ease days", () => {
    let s = newReviewSchedule(now)
    s = scheduleReview(s, true, now)
    expect(s.interval).toBe(1)
    expect(s.dueAt.getTime() - now.getTime()).toBe(DAY)
    s = scheduleReview(s, true, now)
    expect(s.interval).toBe(6)
    s = scheduleReview(s, true, now)
    expect(s.interval).toBe(Math.round(6 * s.ease))
    expect(s.repetitions).toBe(3)
  })

  it("resets on a wrong review and lowers ease, never below the minimum", () => {
    let s = scheduleReview(scheduleReview(newReviewSchedule(now), true, now), true, now)
    s = scheduleReview(s, false, now)
    expect(s.interval).toBe(0)
    expect(s.repetitions).toBe(0)
    expect(s.lapses).toBe(2)
    expect(s.dueAt.getTime() - now.getTime()).toBe(RELEARN_DELAY_MS)
    for (let i = 0; i < 20; i++) s = scheduleReview(s, false, now)
    expect(s.ease).toBe(MIN_EASE)
  })

  it("a mistake in practice makes the item due now", () => {
    const s = lapseReview({ ease: 2.5, interval: 10, repetitions: 3, lapses: 1, dueAt: new Date(now.getTime() + 9 * DAY) }, now)
    expect(s.dueAt.getTime()).toBe(now.getTime())
    expect(s.interval).toBe(0)
    expect(s.lapses).toBe(2)
  })
})

describe("streak", () => {
  const daysAgo = (n: number, hour = 9) => new Date(2026, 11, 17 - n, hour)

  it("counts consecutive days ending today", () => {
    expect(computeStreak([daysAgo(0), daysAgo(1), daysAgo(1, 20), daysAgo(2)], now)).toBe(3)
  })

  it("keeps a streak that ended yesterday", () => {
    expect(computeStreak([daysAgo(1), daysAgo(2)], now)).toBe(2)
  })

  it("is broken by a missing day", () => {
    expect(computeStreak([daysAgo(0), daysAgo(2), daysAgo(3)], now)).toBe(1)
    expect(computeStreak([daysAgo(2)], now)).toBe(0)
    expect(computeStreak([], now)).toBe(0)
  })

  it("crosses month boundaries", () => {
    const jan1 = new Date(2027, 0, 1, 8)
    expect(computeStreak([new Date(2026, 11, 30), new Date(2026, 11, 31), jan1], jan1)).toBe(3)
    expect(dayKey(jan1)).toBe("2027-01-01")
  })
})

describe("accuracy and history", () => {
  const attempt = (over: Partial<AttemptSummary>): AttemptSummary => ({
    id: Math.random().toString(),
    mode: "practice",
    score: 0,
    total: 10,
    durationMs: 1000,
    setTitle: "Set",
    subjectId: "s1",
    subjectName: "Biology",
    createdAt: now,
    ...over,
  })

  it("groups by subject, flags weak ones and skips review sessions", () => {
    const rows = accuracyBySubject([
      attempt({ subjectId: "s1", score: 9 }),
      attempt({ subjectId: "s1", score: 8 }),
      attempt({ subjectId: "s2", subjectName: "Maths", score: 3 }),
      attempt({ subjectId: null, subjectName: "Review", mode: "review", score: 0 }),
      attempt({ subjectId: "s3", subjectName: "Tiny", score: 0, total: 2 }),
    ])
    expect(rows.map((r) => r.subjectName)).toEqual(["Tiny", "Maths", "Biology"])
    expect(rows.find((r) => r.subjectName === "Maths")).toMatchObject({ accuracy: 30, weak: true })
    expect(rows.find((r) => r.subjectName === "Biology")).toMatchObject({ accuracy: 85, weak: false })
    // Too few answers to call it weak.
    expect(rows.find((r) => r.subjectName === "Tiny")!.weak).toBe(false)
  })

  it("orders history oldest first and keeps the latest points", () => {
    const points = scoreHistory(
      [attempt({ score: 5, createdAt: new Date(2026, 0, 2) }), attempt({ score: 10, createdAt: new Date(2026, 0, 1) }), attempt({ total: 0 })],
      5
    )
    expect(points.map((p) => p.percent)).toEqual([100, 50])
  })
})

describe("share slugs", () => {
  it("are long, base62 and unique", () => {
    const slugs = new Set(Array.from({ length: 500 }, () => generateSlug()))
    expect(slugs.size).toBe(500)
    for (const slug of slugs) {
      expect(slug).toHaveLength(SLUG_LENGTH)
      expect(isValidSlug(slug)).toBe(true)
    }
  })

  it("refuse short lengths", () => {
    expect(() => generateSlug(MIN_SLUG_LENGTH - 1)).toThrow()
    expect(generateSlug(MIN_SLUG_LENGTH)).toHaveLength(MIN_SLUG_LENGTH)
  })

  it("validate shape", () => {
    expect(isValidSlug("short")).toBe(false)
    expect(isValidSlug("abc/def-ghijklmnopqr")).toBe(false)
    expect(isValidSlug(undefined)).toBe(false)
  })
})

describe("stable question ids", () => {
  it("keeps existing ids and fills missing or duplicate ones", () => {
    const out = ensureQuestionIds("mcq", [{ id: "a", q: "1" }, { q: "2" }, { id: "a", q: "3" }, { id: "", q: "4" }]) as { id: string }[]
    expect(out[0].id).toBe("a")
    expect(new Set(out.map((q) => q.id)).size).toBe(4)
    expect(out.every((q) => typeof q.id === "string" && q.id.length > 0)).toBe(true)
  })

  it("handles reading passages and their questions", () => {
    const out = ensureQuestionIds("reading", [{ header: "h", content: "c", questions: [{ text: "t" }, { id: "q", text: "u" }] }]) as {
      id: string
      questions: { id: string }[]
    }[]
    expect(out[0].id).toBeTruthy()
    expect(out[0].questions[1].id).toBe("q")
    expect(out[0].questions[0].id).toBeTruthy()
  })

  it("returns the same object when nothing is missing", () => {
    const item = { id: "x", q: "1" }
    expect((ensureQuestionIds("listening", [item]) as unknown[])[0]).toBe(item)
  })
})
