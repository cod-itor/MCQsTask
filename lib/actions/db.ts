'use server'

import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/supabase/get-user'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { ensureQuestionIds } from '@/lib/question-ids'
import { parseContent } from '@/lib/content-validation'
import { getT } from '@/lib/i18n/server'
import type { TFunction } from '@/lib/i18n/translate'

// These actions don't call revalidatePath: the client context applies each
// change itself, so re-sending every subject and file after each save isn't needed.
// Each mutation returns `serverTime` (taken after the write) so the client can
// ignore any older server snapshot of the data.

// ---- Input validation --------------------------------------------------
// Kept intentionally loose so existing saved data always passes: we only
// check the fields the app needs to render a set, and let extra fields through.

const idSchema = z.string().trim().min(1).max(100)
const nameSchema = z.string().trim().min(1, 'Name is required').max(200, 'Name is too long')
const practiceTypeSchema = z.enum(['mcq', 'reading', 'listening'])

// Content checks live in lib/content-validation.ts (pure, unit-tested).

/**
 * A save that was refused for a reason the user can fix. Returned instead of
 * thrown, because thrown messages don't reach the browser in production.
 */
export type SaveRefusal = { error: string }

/** Why a file name can't be used, in the user's language (null when it's fine). */
function nameError(value: unknown, t: TFunction): string | null {
  if (nameSchema.safeParse(value).success) return null
  return typeof value === 'string' && value.trim().length > 200 ? t('save.nameTooLong') : t('save.nameRequired')
}

function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new Error(`Invalid ${label}`)
  }
  return result.data
}

async function requireUser() {
  const user = await getCurrentUser()
  // Session expired mid-action: send the user to sign in again with an explanation
  // (a thrown error would only reach the browser as a generic message).
  if (!user) redirect('/login?reason=session_expired')
  return user
}

// ---- Queries -----------------------------------------------------------

export async function getSubjects() {
  const user = await getCurrentUser()

  if (!user) {
    return []
  }

  // Make sure the user row exists, without writing to the database on every render.
  const ensureUser = async () => {
    try {
      const existing = await prisma.user.findUnique({
        where: { id: user.id },
        select: { email: true },
      })
      if (!existing) {
        await prisma.user.create({ data: { id: user.id, email: user.email! } })
      } else if (user.email && existing.email !== user.email) {
        await prisma.user.update({ where: { id: user.id }, data: { email: user.email } })
      }
    } catch (error) {
      // A parallel render may have created the row first (P2002); safe to ignore.
      console.error('Ensuring user row in getSubjects failed, likely a race condition:', error)
    }
  }

  const [, subjects] = await Promise.all([
    ensureUser(),
    prisma.subject.findMany({
      where: { userId: user.id },
      include: {
        practiceSets: true
      },
      orderBy: { createdAt: 'desc' }
    }),
  ])

  return subjects
}

// ---- Subjects ----------------------------------------------------------

export async function createSubject(name: string) {
  const user = await requireUser()
  const validName = parseOrThrow(nameSchema, name, 'subject name')

  const subject = await prisma.subject.create({
    data: {
      name: validName,
      userId: user.id,
    }
  })

  return { ...subject, serverTime: Date.now() }
}

export async function deleteSubject(id: string) {
  const user = await requireUser()
  const validId = parseOrThrow(idSchema, id, 'subject id')

  await prisma.subject.delete({
    where: {
      id: validId,
      userId: user.id, // Ensure they own it
    }
  })

  // Storage images are intentionally NOT deleted here: exported files and other
  // users' copies may still point at them. TODO: a grace-period sweep of
  // objects that no PracticeSet has referenced for N days.

  return { serverTime: Date.now() }
}

export async function renameSubject(id: string, newName: string) {
  const user = await requireUser()
  const validId = parseOrThrow(idSchema, id, 'subject id')
  const validName = parseOrThrow(nameSchema, newName, 'subject name')

  const subject = await prisma.subject.update({
    where: {
      id: validId,
      userId: user.id,
    },
    data: {
      name: validName,
    }
  })

  return { ...subject, serverTime: Date.now() }
}

export async function toggleFavoriteSubject(id: string, isFavorite: boolean) {
  const user = await requireUser()
  const validId = parseOrThrow(idSchema, id, 'subject id')
  const validFavorite = parseOrThrow(z.boolean(), isFavorite, 'favorite value')

  const subject = await prisma.subject.update({
    where: {
      id: validId,
      userId: user.id,
    },
    data: {
      isFavorite: validFavorite,
    }
  })

  return { ...subject, serverTime: Date.now() }
}

// ---- Practice sets -----------------------------------------------------

export async function savePracticeSet(subjectId: string, title: string, type: string, content: unknown) {
  const user = await requireUser()
  const validSubjectId = parseOrThrow(idSchema, subjectId, 'subject id')
  const t = await getT()
  const titleError = nameError(title, t)
  if (titleError) return { error: titleError } satisfies SaveRefusal
  const validTitle = nameSchema.parse(title)
  const validType = parseOrThrow(practiceTypeSchema, type, 'file type')
  const parsed = parseContent(validType, content, t)
  if (!parsed.ok) return { error: parsed.error } satisfies SaveRefusal
  // Every question gets a stable id (progress and review refer to it).
  const validContent = ensureQuestionIds(validType, parsed.data)

  // Verify they own the subject
  const subject = await prisma.subject.findUnique({
    where: { id: validSubjectId, userId: user.id }
  })

  if (!subject) throw new Error('Subject not found or unauthorized')

  const practiceSet = await prisma.practiceSet.create({
    data: {
      subjectId: validSubjectId,
      title: validTitle,
      type: validType,
      content: validContent as any,
    }
  })

  return { ...practiceSet, serverTime: Date.now() }
}

export async function deletePracticeSet(id: string) {
  const user = await requireUser()
  const validId = parseOrThrow(idSchema, id, 'file id')

  // We need to verify ownership through the subject
  const practiceSet = await prisma.practiceSet.findUnique({
    where: { id: validId },
    include: { subject: true }
  })

  if (!practiceSet || practiceSet.subject.userId !== user.id) {
    throw new Error('Unauthorized')
  }

  await prisma.practiceSet.delete({
    where: { id: validId }
  })

  // Images are kept (see deleteSubject).

  return { serverTime: Date.now() }
}

/**
 * Updates a practice set's title and, when given, its content.
 * Leave `content` undefined to only rename (avoids re-uploading large sets).
 */
export async function updatePracticeSet(id: string, title: string, content?: unknown) {
  const user = await requireUser()
  const validId = parseOrThrow(idSchema, id, 'file id')

  const practiceSet = await prisma.practiceSet.findUnique({
    where: { id: validId },
    include: { subject: true }
  })

  if (!practiceSet || practiceSet.subject.userId !== user.id) {
    throw new Error('Unauthorized')
  }

  // Only a changed title is checked, so a legacy title never blocks saving content.
  const t = await getT()
  let validTitle = practiceSet.title
  if (title !== practiceSet.title) {
    const titleError = nameError(title, t)
    if (titleError) return { error: titleError } satisfies SaveRefusal
    validTitle = nameSchema.parse(title)
  }

  let validContent: unknown = undefined
  if (content !== undefined) {
    const parsed = parseContent(practiceSet.type, content, t)
    if (!parsed.ok) return { error: parsed.error } satisfies SaveRefusal
    validContent = ensureQuestionIds(practiceSet.type, parsed.data)
  }

  const updated = await prisma.practiceSet.update({
    where: { id: validId },
    data: validContent === undefined
      ? { title: validTitle }
      : { title: validTitle, content: validContent as any }
  })

  // Questions removed in this edit no longer need reviewing.
  if (validContent !== undefined && practiceSet.type === 'mcq' && Array.isArray(validContent)) {
    const ids = validContent
      .map((q) => (q as { id?: unknown })?.id)
      .filter((id): id is string => typeof id === 'string')
    await prisma.reviewItem
      .deleteMany({ where: { practiceSetId: validId, questionId: { notIn: ids } } })
      .catch((error) => console.error('Removing review items of deleted questions failed:', error))
  }

  return { ...updated, serverTime: Date.now() }
}
