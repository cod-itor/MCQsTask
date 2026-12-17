'use server'

import prisma from '@/lib/prisma'
import { getSessionUser } from '@/lib/supabase/get-user'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { generateSlug, isValidSlug } from '@/lib/share/slug'
import { ensureQuestionIds } from '@/lib/question-ids'
import {
  IMAGE_BUCKET,
  IMAGE_KEYS,
  extensionForMime,
  imageObjectPath,
  isAlreadyExistsError,
  replaceImageValues,
  sha256Hex,
  storagePathFromUrl,
} from '@/lib/image-storage'

const idSchema = z.string().trim().min(1).max(100)

// The user is verified locally from the session token (no Supabase Auth call); the
// queries check ownership in the database. See docs/PERFORMANCE.md ("Auth checks").
async function requireUser() {
  const user = await getSessionUser()
  if (!user) redirect('/login?reason=session_expired')
  return user
}

export interface ShareLinkInfo {
  slug: string
  enabled: boolean
}

/** The set's active share link, if any (owner only). */
export async function getShareLink(practiceSetId: string): Promise<ShareLinkInfo | null> {
  const user = await requireUser()
  const setId = idSchema.parse(practiceSetId)
  // Only the user's own links match (ownerId), so no separate ownership query.
  const link = await prisma.shareLink.findFirst({
    where: { practiceSetId: setId, ownerId: user.id, enabled: true },
    orderBy: { createdAt: 'desc' },
    select: { slug: true, enabled: true },
  })
  return link
}

/**
 * Returns the set's active link, creating one if needed. A link that was turned
 * off is never switched back on: a new link gets a new slug.
 */
export async function createShareLink(practiceSetId: string): Promise<ShareLinkInfo> {
  const user = await requireUser()
  const setId = idSchema.parse(practiceSetId)

  // One query: the set must be the user's own, and may already have an active link.
  const [owned] = await prisma.$queryRaw<{ slug: string | null }[]>`
    SELECT (
      SELECT l.slug FROM "ShareLink" l
      WHERE l."practiceSetId" = p.id AND l."ownerId" = ${user.id} AND l.enabled
      ORDER BY l."createdAt" DESC LIMIT 1
    ) AS slug
    FROM "PracticeSet" p
    JOIN "Subject" s ON s.id = p."subjectId"
    WHERE p.id = ${setId} AND s."userId" = ${user.id}
  `
  if (!owned) throw new Error('Unauthorized')
  if (owned.slug) return { slug: owned.slug, enabled: true }

  return prisma.shareLink.create({
    data: { slug: generateSlug(), practiceSetId: setId, ownerId: user.id },
    select: { slug: true, enabled: true },
  })
}

/** Turns off every link to the set. Anyone opening an old link sees "link not available". */
export async function disableShareLink(practiceSetId: string): Promise<{ ok: true }> {
  const user = await requireUser()
  const setId = idSchema.parse(practiceSetId)
  // Only the user's own links match (ownerId), so no separate ownership query.
  await prisma.shareLink.updateMany({
    where: { practiceSetId: setId, ownerId: user.id, enabled: true },
    data: { enabled: false },
  })
  return { ok: true }
}

const importSchema = z.object({ slug: z.string(), subjectId: idSchema })

/**
 * Copies the images of someone else's shared set into the importer's own
 * Storage folder, so the copy keeps working if the owner deletes theirs.
 * Best effort: an image that can't be copied keeps its original URL.
 */
async function copyForeignImages(userId: string, content: unknown[]): Promise<unknown[]> {
  // Only ever fetch from our own Supabase project (never a URL taken at face value).
  let ownOrigin: string
  try {
    ownOrigin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').origin
  } catch {
    return content
  }
  const foreign = new Set<string>()
  for (const item of content) {
    if (!item || typeof item !== 'object') continue
    for (const key of IMAGE_KEYS) {
      const value = (item as Record<string, unknown>)[key]
      const path = storagePathFromUrl(value)
      if (!path || path.startsWith(`${userId}/`)) continue
      try {
        if (new URL(value as string).origin === ownOrigin) foreign.add(value as string)
      } catch {
        // Not a URL.
      }
    }
  }
  if (foreign.size === 0) return content

  const supabase = await createClient()
  const map = new Map<string, string>()
  for (const url of [...foreign].slice(0, 200)) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: 'error' })
      if (!response.ok) continue
      const type = (response.headers.get('content-type') ?? 'image/jpeg').split(';')[0].trim().toLowerCase()
      if (!/^image\/(png|jpeg|gif|webp)$/.test(type)) continue
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (bytes.length > 5 * 1024 * 1024) continue
      const path = imageObjectPath(userId, await sha256Hex(bytes), extensionForMime(type))
      const { error } = await supabase.storage
        .from(IMAGE_BUCKET)
        .upload(path, bytes, { contentType: type, cacheControl: '31536000', upsert: false })
      if (error && !isAlreadyExistsError(error)) continue
      map.set(url, supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl)
    } catch {
      // Keep the original URL.
    }
  }
  return replaceImageValues(content, map)
}

/** Copies a shared set into one of the signed-in user's subjects. */
export async function importSharedSet(slug: string, subjectId: string) {
  const user = await getSessionUser()
  if (!user) return { ok: false as const, error: 'signin' as const }
  const parsed = importSchema.safeParse({ slug, subjectId })
  if (!parsed.success || !isValidSlug(parsed.data.slug)) return { ok: false as const, error: 'unavailable' as const }

  const [link, subject] = await Promise.all([
    prisma.shareLink.findFirst({
      where: { slug: parsed.data.slug, enabled: true },
      select: { practiceSet: { select: { title: true, type: true, content: true } } },
    }),
    prisma.subject.findFirst({ where: { id: parsed.data.subjectId, userId: user.id }, select: { id: true } }),
  ])
  if (!link) return { ok: false as const, error: 'unavailable' as const }
  if (!subject) return { ok: false as const, error: 'subject' as const }

  const source = link.practiceSet
  let content: unknown = Array.isArray(source.content) ? source.content : []
  if (source.type === 'listening') content = await copyForeignImages(user.id, content as unknown[])
  content = ensureQuestionIds(source.type, content)

  const created = await prisma.practiceSet.create({
    data: { subjectId: subject.id, title: source.title, type: source.type, content: content as never },
    select: { id: true, type: true },
  })
  return { ok: true as const, setId: created.id, type: created.type, serverTime: Date.now() }
}
