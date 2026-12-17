'use server'

import prisma from '@/lib/prisma'
import { getCurrentUser, getSessionUser } from '@/lib/supabase/get-user'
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

/** A practice set without its content (loaded on demand with getPracticeSetContent). */
export interface PracticeSetMeta {
  id: string
  subjectId: string
  title: string
  type: string
  createdAt: Date
  updatedAt: Date
  /** Number of items in the content (questions, passages or words). */
  count: number
}

export interface SubjectMeta {
  id: string
  name: string
  isFavorite: boolean
  createdAt: Date
  updatedAt: Date
  practiceSets: PracticeSetMeta[]
}

interface SubjectSetRow {
  dbEmail: string | null
  subjectId: string | null
  subjectName: string | null
  isFavorite: boolean | null
  subjectCreatedAt: Date | null
  subjectUpdatedAt: Date | null
  setId: string | null
  title: string | null
  type: string | null
  setCreatedAt: Date | null
  setUpdatedAt: Date | null
  count: number | null
}

/** Makes sure the user's row exists and has the current email. Rarely needed (see getSubjects). */
async function ensureUserRow(user: { id: string; email?: string }, dbEmail: string | null) {
  try {
    if (dbEmail === null) {
      if (user.email) await prisma.user.create({ data: { id: user.id, email: user.email } })
    } else if (user.email && dbEmail !== user.email) {
      await prisma.user.update({ where: { id: user.id }, data: { email: user.email } })
    }
  } catch (error) {
    // A parallel render may have created the row first (P2002); safe to ignore.
    console.error('Ensuring user row in getSubjects failed, likely a race condition:', error)
  }
}

/**
 * The user's subjects and their sets' metadata (no content), newest subject first.
 * One database round trip: content is loaded per set when it's opened, so a page
 * no longer carries every question and image of every set.
 */
export async function getSubjects(): Promise<SubjectMeta[]> {
  const user = await getSessionUser()

  if (!user) {
    return []
  }

  // The left join from a single row always returns at least one row, so the user's
  // row (and its email) is known even without subjects.
  const rows = await prisma.$queryRaw<SubjectSetRow[]>`
    SELECT
      (SELECT u.email FROM "User" u WHERE u.id = ${user.id}) AS "dbEmail",
      s.id AS "subjectId", s.name AS "subjectName", s."isFavorite",
      s."createdAt" AS "subjectCreatedAt", s."updatedAt" AS "subjectUpdatedAt",
      p.id AS "setId", p.title, p.type, p."createdAt" AS "setCreatedAt", p."updatedAt" AS "setUpdatedAt",
      CASE WHEN jsonb_typeof(p.content) = 'array' THEN jsonb_array_length(p.content) ELSE 0 END AS "count"
    FROM (SELECT 1) AS one
    LEFT JOIN "Subject" s ON s."userId" = ${user.id}
    LEFT JOIN "PracticeSet" p ON p."subjectId" = s.id
    ORDER BY s."createdAt" DESC, s.id, p."createdAt" ASC, p.id
  `

  // Normally a no-op: the row is created on the first visit and kept in sync if the
  // email changes (only then is there a write).
  const dbEmail = rows[0]?.dbEmail ?? null
  if (dbEmail === null || (user.email && dbEmail !== user.email)) {
    await ensureUserRow(user, dbEmail)
  }

  const subjects: SubjectMeta[] = []
  const byId = new Map<string, SubjectMeta>()
  for (const row of rows) {
    if (!row.subjectId) continue
    let subject = byId.get(row.subjectId)
    if (!subject) {
      subject = {
        id: row.subjectId,
        name: row.subjectName ?? '',
        isFavorite: row.isFavorite ?? false,
        createdAt: row.subjectCreatedAt!,
        updatedAt: row.subjectUpdatedAt!,
        practiceSets: [],
      }
      byId.set(row.subjectId, subject)
      subjects.push(subject)
    }
    if (row.setId) {
      subject.practiceSets.push({
        id: row.setId,
        subjectId: row.subjectId,
        title: row.title ?? '',
        type: row.type ?? '',
        createdAt: row.setCreatedAt!,
        updatedAt: row.setUpdatedAt!,
        count: Number(row.count ?? 0),
      })
    }
  }

  return subjects
}

/**
 * One set's content, loaded when the set is opened (practice, exam, editors).
 * Only the owner can read it.
 */
export async function getPracticeSetContent(id: string) {
  const user = await getSessionUser()
  if (!user) redirect('/login?reason=session_expired')
  const validId = parseOrThrow(idSchema, id, 'file id')

  const set = await prisma.practiceSet.findFirst({
    where: { id: validId, subject: { userId: user.id } },
    select: { id: true, type: true, content: true, updatedAt: true },
  })
  if (!set) throw new Error('File not found')

  return { id: set.id, type: set.type, content: set.content, updatedAt: set.updatedAt, serverTime: Date.now() }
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
    where: { id: validSubjectId, userId: user.id },
    select: { id: true },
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

  // We need to verify ownership through the subject (without loading the content).
  const practiceSet = await prisma.practiceSet.findUnique({
    where: { id: validId },
    select: { subject: { select: { userId: true } } },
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
    select: { title: true, type: true, subject: { select: { userId: true } } },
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

  // A rename doesn't send the content back (it can be several MB of images).
  const updated = validContent === undefined
    ? await prisma.practiceSet.update({
        where: { id: validId },
        data: { title: validTitle },
        select: { id: true, subjectId: true, title: true, type: true, createdAt: true, updatedAt: true },
      })
    : await prisma.practiceSet.update({
        where: { id: validId },
        data: { title: validTitle, content: validContent as any },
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
