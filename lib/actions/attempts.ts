'use server'

import prisma from '@/lib/prisma'
import { getSessionUser } from '@/lib/supabase/get-user'
import { after } from 'next/server'
import { z } from 'zod'
import { lapseReview, newReviewSchedule } from '@/lib/progress/sm2'
import type { AttemptSummary } from '@/lib/progress/stats'
import { isMissingTableError } from '@/lib/prisma-errors'

// Progress tracking. Saving an attempt must never interrupt studying, so these
// actions return `{ ok: false }` instead of redirecting when the session is gone.

const modeSchema = z.enum(['practice', 'exam', 'reading', 'listening', 'review'])
const MAX_QUESTIONS = 5000

const attemptSchema = z
  .object({
    practiceSetId: z.string().trim().min(1).max(100).nullable(),
    mode: modeSchema,
    score: z.number().int().min(0).max(MAX_QUESTIONS),
    total: z.number().int().min(1).max(MAX_QUESTIONS),
    durationMs: z.number().int().min(0).max(7 * 24 * 60 * 60 * 1000),
    results: z
      .array(
        z.object({
          questionId: z.string().trim().min(1).max(200),
          correct: z.boolean(),
          // Review sessions mix sets: each result names its own set.
          practiceSetId: z.string().trim().min(1).max(100).optional(),
        })
      )
      .max(MAX_QUESTIONS),
  })
  .refine((a) => a.score <= a.total, 'Score is higher than the total')
  .refine((a) => a.mode === 'review' || a.practiceSetId !== null, 'A set is required')

export type AttemptInput = z.input<typeof attemptSchema>

/** Ids of the MCQ questions in a set's content. */
function mcqIds(content: unknown): Set<string> {
  const ids = new Set<string>()
  if (Array.isArray(content)) {
    for (const item of content) {
      const id = (item as { id?: unknown } | null)?.id
      if (typeof id === 'string') ids.add(id)
    }
  }
  return ids
}

/**
 * Saves a finished session. For MCQ practice and exams, every wrong answer also
 * creates (or resets) a review item for "Review my mistakes".
 */
export async function recordAttempt(input: AttemptInput): Promise<{ ok: boolean; unavailable?: boolean }> {
  try {
    return await saveAttempt(input)
  } catch (error) {
    // Progress tables not created yet (migration pending): skip quietly.
    if (isMissingTableError(error)) return { ok: false, unavailable: true }
    throw error
  }
}

async function saveAttempt(input: AttemptInput): Promise<{ ok: boolean }> {
  // Verified locally from the session token (no Supabase Auth call); the insert below
  // only accepts the user's own set. See docs/PERFORMANCE.md ("Auth checks").
  const user = await getSessionUser()
  if (!user) return { ok: false }
  const parsed = attemptSchema.safeParse(input)
  if (!parsed.success) return { ok: false }
  const attempt = parsed.data
  const results = attempt.results.map(({ questionId, correct, practiceSetId: setId }) =>
    setId ? { questionId, correct, practiceSetId: setId } : { questionId, correct }
  )

  if (attempt.mode === 'review') {
    await prisma.attempt.create({
      data: {
        userId: user.id,
        practiceSetId: null,
        subjectId: null,
        setTitle: 'Review',
        subjectName: 'Review',
        mode: attempt.mode,
        score: attempt.score,
        total: attempt.total,
        durationMs: attempt.durationMs,
        results,
      },
    })
    return { ok: true }
  }

  // One statement: the attempt is saved only for the user's own set, with the set's
  // and subject's names copied in (they're kept if the set is deleted later).
  const [saved] = await prisma.$queryRaw<{ type: string }[]>`
    WITH src AS (
      SELECT p.id, p.title, p.type, s.id AS "subjectId", s.name AS "subjectName"
      FROM "PracticeSet" p
      JOIN "Subject" s ON s.id = p."subjectId"
      WHERE p.id = ${attempt.practiceSetId!} AND s."userId" = ${user.id}
    ), ins AS (
      INSERT INTO "Attempt" (id, "userId", "practiceSetId", "subjectId", "setTitle", "subjectName", mode, score, total, "durationMs", results, "createdAt")
      SELECT ${crypto.randomUUID()}, ${user.id}, src.id, src."subjectId", src.title, src."subjectName", ${attempt.mode},
             ${attempt.score}, ${attempt.total}, ${attempt.durationMs}, ${JSON.stringify(results)}::jsonb, ${new Date().toISOString()}::timestamp(3)
      FROM src
      RETURNING id
    )
    SELECT src.type FROM src, ins
  `
  if (!saved) return { ok: false }

  // Mistakes in MCQ practice and exams go to review (only questions that really exist
  // in the set). Done after the response: nothing on screen waits for it.
  const practiceSetId = attempt.practiceSetId!
  const wrongIds = [...new Set(attempt.results.filter((r) => !r.correct).map((r) => r.questionId))]
  if ((attempt.mode === 'practice' || attempt.mode === 'exam') && saved.type === 'mcq' && wrongIds.length > 0) {
    after(async () => {
      try {
        const set = await prisma.practiceSet.findUnique({ where: { id: practiceSetId }, select: { content: true } })
        const ids = mcqIds(set?.content)
        const wrong = wrongIds.filter((id) => ids.has(id))
        if (wrong.length > 0) await addMistakes(user.id, practiceSetId, wrong)
      } catch (error) {
        console.error('Saving review items failed:', error)
      }
    })
  }

  return { ok: true }
}

async function addMistakes(userId: string, practiceSetId: string, questionIds: string[]) {
  const now = new Date()
  const existing = await prisma.reviewItem.findMany({
    where: { userId, practiceSetId, questionId: { in: questionIds } },
  })
  const byQuestion = new Map(existing.map((item) => [item.questionId, item]))

  const fresh = questionIds.filter((id) => !byQuestion.has(id))
  if (fresh.length > 0) {
    const s = newReviewSchedule(now)
    await prisma.reviewItem.createMany({
      data: fresh.map((questionId) => ({ userId, practiceSetId, questionId, ...s })),
      skipDuplicates: true,
    })
  }
  await Promise.all(
    existing.map((item) => {
      const s = lapseReview(item, now)
      return prisma.reviewItem.update({ where: { id: item.id }, data: s })
    })
  )
}

export interface ProgressData {
  attempts: AttemptSummary[]
  dueCount: number
}

/** The user's attempts from the last year (newest first) for the Progress page. */
export async function getProgressData(): Promise<ProgressData | null> {
  // Read-only: the session token is enough (no Supabase Auth call).
  const user = await getSessionUser()
  if (!user) return null
  const since = new Date(Date.now() - 366 * 24 * 60 * 60 * 1000)
  let attempts, dueCount
  try {
    ;[attempts, dueCount] = await Promise.all([
    prisma.attempt.findMany({
      where: { userId: user.id, createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
      take: 2000,
      select: {
        id: true,
        mode: true,
        score: true,
        total: true,
        durationMs: true,
        setTitle: true,
        subjectId: true,
        subjectName: true,
        createdAt: true,
      },
    }),
    prisma.reviewItem.count({ where: { userId: user.id, dueAt: { lte: new Date() } } }),
    ])
  } catch (error) {
    // Progress tables not created yet (migration pending): show the empty state.
    if (isMissingTableError(error)) return { attempts: [], dueCount: 0 }
    throw error
  }
  return {
    attempts: attempts.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
    dueCount,
  }
}
