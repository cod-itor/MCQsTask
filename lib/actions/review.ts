'use server'

import prisma from '@/lib/prisma'
import { getSessionUser } from '@/lib/supabase/get-user'
import { z } from 'zod'
import { scheduleReview } from '@/lib/progress/sm2'
import type { MCQ } from '@/lib/types'
import { isMissingTableError } from '@/lib/prisma-errors'

const MAX_SESSION = 50

export interface ReviewCard {
  itemId: string
  practiceSetId: string
  setTitle: string
  subjectName: string
  lapses: number
  question: MCQ
}

function isUsableMcq(value: unknown): value is MCQ {
  if (!value || typeof value !== 'object') return false
  const q = value as Partial<MCQ>
  return (
    typeof q.id === 'string' &&
    typeof q.q === 'string' &&
    Array.isArray(q.opts) &&
    q.opts.length >= 2 &&
    typeof q.answer === 'number' &&
    q.answer >= 0 &&
    q.answer < q.opts.length
  )
}

/** Number of review questions due now (for the dashboard badge). */
export async function getDueReviewCount(): Promise<number> {
  // Read-only: the session token is enough (no Supabase Auth call).
  const user = await getSessionUser()
  if (!user) return 0
  try {
    return await prisma.reviewItem.count({ where: { userId: user.id, dueAt: { lte: new Date() } } })
  } catch (error) {
    if (isMissingTableError(error)) return 0
    throw error
  }
}

/**
 * Due questions across all sets, oldest due first. Items whose question was
 * deleted (or can no longer be answered) are removed here; edited questions are
 * simply shown in their current form.
 */
export async function getReviewQueue(): Promise<ReviewCard[] | null> {
  // Reads the user's own queue: the session token is enough (no Supabase Auth call).
  const user = await getSessionUser()
  if (!user) return null
  try {
    return await loadReviewQueue(user.id)
  } catch (error) {
    // Review table not created yet (migration pending): nothing to review.
    if (isMissingTableError(error)) return []
    throw error
  }
}

async function loadReviewQueue(userId: string): Promise<ReviewCard[]> {
  const user = { id: userId }

  const items = await prisma.reviewItem.findMany({
    where: { userId: user.id, dueAt: { lte: new Date() } },
    orderBy: { dueAt: 'asc' },
    take: MAX_SESSION * 2,
  })
  if (items.length === 0) return []

  const setIds = [...new Set(items.map((i) => i.practiceSetId))]
  const sets = await prisma.practiceSet.findMany({
    where: { id: { in: setIds }, subject: { userId: user.id } },
    select: { id: true, title: true, type: true, content: true, subject: { select: { name: true } } },
  })
  const questionsBySet = new Map(
    sets.map((set) => {
      const byId = new Map<string, MCQ>()
      if (set.type === 'mcq' && Array.isArray(set.content)) {
        for (const q of set.content) if (isUsableMcq(q)) byId.set(q.id, q)
      }
      return [set.id, { set, byId }]
    })
  )

  const cards: ReviewCard[] = []
  const stale: string[] = []
  for (const item of items) {
    const entry = questionsBySet.get(item.practiceSetId)
    const question = entry?.byId.get(item.questionId)
    if (!entry || !question) {
      stale.push(item.id)
      continue
    }
    if (cards.length < MAX_SESSION) {
      cards.push({
        itemId: item.id,
        practiceSetId: item.practiceSetId,
        setTitle: entry.set.title,
        subjectName: entry.set.subject.name,
        lapses: item.lapses,
        question,
      })
    }
  }

  if (stale.length > 0) {
    await prisma.reviewItem.deleteMany({ where: { id: { in: stale }, userId: user.id } }).catch((error) => {
      console.error('Removing stale review items failed:', error)
    })
  }
  return cards
}

const answerSchema = z.object({ itemId: z.string().trim().min(1).max(100), correct: z.boolean() })

/** Grades one review answer and schedules the next review. */
export async function submitReviewAnswer(itemId: string, correct: boolean): Promise<{ ok: boolean; dueAt?: string }> {
  // Verified locally from the session token; the item must be the user's own (userId below).
  const user = await getSessionUser()
  if (!user) return { ok: false }
  const parsed = answerSchema.safeParse({ itemId, correct })
  if (!parsed.success) return { ok: false }

  const item = await prisma.reviewItem.findFirst({ where: { id: parsed.data.itemId, userId: user.id } })
  if (!item) return { ok: false }

  const now = new Date()
  const next = scheduleReview(item, parsed.data.correct, now)
  await prisma.reviewItem.update({ where: { id: item.id }, data: { ...next, lastReviewedAt: now } })
  return { ok: true, dueAt: next.dueAt.toISOString() }
}
