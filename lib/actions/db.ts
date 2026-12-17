'use server'

import prisma from '@/lib/prisma'
import { getCurrentUser } from '@/lib/supabase/get-user'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { cleanupOrphanedImages } from '@/lib/image-cleanup'
import { ensureQuestionIds } from '@/lib/question-ids'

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

const mcqItemSchema = z
  .object({ q: z.string(), opts: z.array(z.unknown()), answer: z.number() })
  .passthrough()
const readingItemSchema = z
  .object({ content: z.string(), questions: z.array(z.unknown()) })
  .passthrough()
const listeningItemSchema = z.object({ q: z.string() }).passthrough()

const contentSchemaByType = {
  mcq: z.array(mcqItemSchema),
  reading: z.array(readingItemSchema),
  listening: z.array(listeningItemSchema),
} as const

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

  // Remember the images its listening sets use, to delete them afterwards.
  const listeningSets = await prisma.practiceSet.findMany({
    where: { subjectId: validId, type: 'listening', subject: { userId: user.id } },
    select: { content: true },
  })

  await prisma.subject.delete({
    where: {
      id: validId,
      userId: user.id, // Ensure they own it
    }
  })

  await cleanupOrphanedImages(user.id, listeningSets.map((set) => set.content))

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
  const validTitle = parseOrThrow(nameSchema, title, 'file name')
  const validType = parseOrThrow(practiceTypeSchema, type, 'file type')
  // Every question gets a stable id (progress and review refer to it).
  const validContent = ensureQuestionIds(
    validType,
    parseOrThrow(contentSchemaByType[validType] as z.ZodType<unknown>, content, 'file content')
  )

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

  if (practiceSet.type === 'listening') {
    await cleanupOrphanedImages(user.id, [practiceSet.content])
  }

  return { serverTime: Date.now() }
}

/**
 * Updates a practice set's title and, when given, its content.
 * Leave `content` undefined to only rename (avoids re-uploading large sets).
 */
export async function updatePracticeSet(id: string, title: string, content?: unknown) {
  const user = await requireUser()
  const validId = parseOrThrow(idSchema, id, 'file id')
  const validTitle = parseOrThrow(nameSchema, title, 'file name')

  const practiceSet = await prisma.practiceSet.findUnique({
    where: { id: validId },
    include: { subject: true }
  })

  if (!practiceSet || practiceSet.subject.userId !== user.id) {
    throw new Error('Unauthorized')
  }

  let validContent: unknown = undefined
  if (content !== undefined) {
    const type = practiceTypeSchema.safeParse(practiceSet.type)
    // Unknown legacy types: only require an array.
    const schema = type.success ? contentSchemaByType[type.data] : z.array(z.unknown())
    validContent = ensureQuestionIds(practiceSet.type, parseOrThrow(schema as z.ZodType<unknown>, content, 'file content'))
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

  // Images replaced or removed in this edit.
  if (validContent !== undefined && practiceSet.type === 'listening') {
    await cleanupOrphanedImages(user.id, [practiceSet.content])
  }

  return { ...updated, serverTime: Date.now() }
}
