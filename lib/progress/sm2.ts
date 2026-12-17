// A small SM-2 style schedule for "Review my mistakes".
// Each answer is graded as correct (quality 4) or wrong (quality 1).

export interface ReviewSchedule {
  ease: number
  interval: number // days
  repetitions: number // correct answers in a row
  lapses: number
  dueAt: Date
}

export const MIN_EASE = 1.3
export const DEFAULT_EASE = 2.5
/** A missed question comes back this soon (same study session or later today). */
export const RELEARN_DELAY_MS = 10 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** Schedule for a question just answered wrong for the first time: due right away. */
export function newReviewSchedule(now: Date): ReviewSchedule {
  return { ease: DEFAULT_EASE, interval: 0, repetitions: 0, lapses: 1, dueAt: now }
}

/** Next schedule after one review. */
export function scheduleReview(state: ReviewSchedule, correct: boolean, now: Date): ReviewSchedule {
  const quality = correct ? 4 : 1
  // SM-2 ease update, never below MIN_EASE.
  const ease = Math.max(
    MIN_EASE,
    Math.round((state.ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))) * 100) / 100
  )

  if (!correct) {
    return {
      ease,
      interval: 0,
      repetitions: 0,
      lapses: state.lapses + 1,
      dueAt: new Date(now.getTime() + RELEARN_DELAY_MS),
    }
  }

  const repetitions = state.repetitions + 1
  const interval =
    repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.max(1, Math.round(Math.max(state.interval, 1) * ease))
  return {
    ease,
    interval,
    repetitions,
    lapses: state.lapses,
    dueAt: new Date(now.getTime() + interval * DAY_MS),
  }
}

/** Answered wrong again outside Review (practice or exam): back to the start, due now. */
export function lapseReview(state: ReviewSchedule, now: Date): ReviewSchedule {
  return { ...scheduleReview(state, false, now), dueAt: now }
}
