'use server'

import prisma from '@/lib/prisma'
import { getSessionUser } from '@/lib/supabase/get-user'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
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

/**
 * The signed-in user for a change. Verified locally from the session token (ES256
 * signature, no Supabase Auth call); every query below still checks ownership in the
 * database. See docs/PERFORMANCE.md ("Auth checks") for the trade-off.
 */
async function requireUser() {
  const user = await getSessionUser()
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
// Each save is one database statement where possible: with Supabase's transaction
// pooler every statement costs several round trips (see docs/PERFORMANCE.md).

/** A set as the client needs it back after a write (content only when it changed). */
interface SetRow {
  id: string
  subjectId: string
  title: string
  type: string
  createdAt: Date
  updatedAt: Date
}

/** Timestamp parameter stored like Prisma stores it (UTC, without time zone). */
const utcNow = () => new Date().toISOString()

/**
 * The content to send back: only when the server changed it (new question ids or
 * normalised fields). Otherwise the client keeps what it sent, so a large set (MBs of
 * images) isn't downloaded again after every save.
 */
function contentIfChanged(saved: unknown, sent: unknown): unknown {
  return JSON.stringify(saved) === JSON.stringify(sent) ? undefined : saved
}

/** Questions removed in an edit no longer need reviewing (after the response; best effort). */
function removeStaleReviewItems(setId: string, type: string, content: unknown) {
  if (type !== 'mcq' || !Array.isArray(content)) return
  const ids = content
    .map((q) => (q as { id?: unknown })?.id)
    .filter((id): id is string => typeof id === 'string')
  after(() =>
    prisma.reviewItem
      .deleteMany({ where: { practiceSetId: setId, questionId: { notIn: ids } } })
      .then(() => undefined)
      .catch((error) => console.error('Removing review items of deleted questions failed:', error))
  )
}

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

  // One statement: inserted only into a subject this user owns.
  const now = utcNow()
  const [practiceSet] = await prisma.$queryRaw<SetRow[]>`
    INSERT INTO "PracticeSet" (id, "subjectId", title, type, content, "createdAt", "updatedAt")
    SELECT ${crypto.randomUUID()}, s.id, ${validTitle}, ${validType}, ${JSON.stringify(validContent)}::jsonb,
           ${now}::timestamp(3), ${now}::timestamp(3)
    FROM "Subject" s
    WHERE s.id = ${validSubjectId} AND s."userId" = ${user.id}
    RETURNING id, "subjectId", title, type, "createdAt", "updatedAt"
  `

  if (!practiceSet) throw new Error('Subject not found or unauthorized')

  return { ...practiceSet, content: contentIfChanged(validContent, content), serverTime: Date.now() }
}

export async function deletePracticeSet(id: string) {
  const user = await requireUser()
  const validId = parseOrThrow(idSchema, id, 'file id')

  // One statement: deleted only if this user owns the set's subject.
  const deleted = await prisma.$executeRaw`
    DELETE FROM "PracticeSet" p
    USING "Subject" s
    WHERE p.id = ${validId} AND s.id = p."subjectId" AND s."userId" = ${user.id}
  `

  if (deleted === 0) {
    throw new Error('Unauthorized')
  }

  // Images are kept (see deleteSubject).

  return { serverTime: Date.now() }
}

/**
 * Updates a practice set's title and, when given, its content.
 * Leave `content` undefined to only rename (avoids re-uploading large sets).
 * `type` is the set's type as the client knows it: with it a save is a single
 * statement (the database checks it); without it the type is read first.
 */
export async function updatePracticeSet(id: string, title: string, content?: unknown, type?: string) {
  const user = await requireUser()
  const validId = parseOrThrow(idSchema, id, 'file id')
  const t = await getT()

  // Rename only: one statement, which also checks ownership.
  if (content === undefined) {
    const titleError = nameError(title, t)
    if (titleError) return { error: titleError } satisfies SaveRefusal
    const [renamed] = await prisma.$queryRaw<SetRow[]>`
      UPDATE "PracticeSet" p
      SET title = ${nameSchema.parse(title)}, "updatedAt" = ${utcNow()}::timestamp(3)
      FROM "Subject" s
      WHERE p.id = ${validId} AND s.id = p."subjectId" AND s."userId" = ${user.id}
      RETURNING p.id, p."subjectId", p.title, p.type, p."createdAt", p."updatedAt"
    `
    if (!renamed) throw new Error('Unauthorized')
    return { ...renamed, serverTime: Date.now() }
  }

  // The type decides how the content is checked. A valid title can be written as is;
  // an invalid one is only accepted when it's the set's current (legacy) title.
  const claimedType = practiceTypeSchema.safeParse(type)
  const titleOk = nameError(title, t) === null
  let current: { title: string; type: string } | null = null
  if (!claimedType.success || !titleOk) {
    current = await prisma.practiceSet.findFirst({
      where: { id: validId, subject: { userId: user.id } },
      select: { title: true, type: true },
    })
    if (!current) throw new Error('Unauthorized')
  }
  const setType = current?.type ?? (claimedType.success ? claimedType.data : '')

  let validTitle: string = title
  if (!titleOk) {
    if (title !== current!.title) return { error: nameError(title, t)! } satisfies SaveRefusal
    validTitle = current!.title
  } else {
    validTitle = nameSchema.parse(title)
  }

  const parsed = parseContent(setType, content, t)
  if (!parsed.ok) return { error: parsed.error } satisfies SaveRefusal
  const validContent = ensureQuestionIds(setType, parsed.data)

  // One statement: written only if this user owns the set and the type matches.
  const [updated] = await prisma.$queryRaw<SetRow[]>`
    UPDATE "PracticeSet" p
    SET title = ${validTitle}, content = ${JSON.stringify(validContent)}::jsonb, "updatedAt" = ${utcNow()}::timestamp(3)
    FROM "Subject" s
    WHERE p.id = ${validId} AND p.type = ${setType} AND s.id = p."subjectId" AND s."userId" = ${user.id}
    RETURNING p.id, p."subjectId", p.title, p.type, p."createdAt", p."updatedAt"
  `
  if (!updated) throw new Error('Unauthorized')

  removeStaleReviewItems(validId, setType, validContent)

  return { ...updated, content: contentIfChanged(validContent, content), serverTime: Date.now() }
}
