import "server-only"

import { cache } from "react"
import prisma from "@/lib/prisma"
import { isInlineImage } from "@/lib/image-storage"
import { isValidSlug } from "@/lib/share/slug"
import { isMissingTableError } from "@/lib/prisma-errors"

export const PREVIEW_ITEMS = 5

export type SharedPreview =
  | { type: "mcq"; title: string; count: number; items: { q: string; opts: string[] }[] }
  | { type: "reading"; title: string; count: number; passages: number; items: { header: string; questions: string[] }[] }
  | { type: "listening"; title: string; count: number; items: { q: string; imageUrl?: string }[] }

const str = (value: unknown) => (typeof value === "string" ? value : "")

/**
 * Public, read-only preview of a shared set. Returns only the set's title, type,
 * size and its first few questions: never answers, owner details or other data.
 * Null for an unknown or turned-off link.
 */
export const getSharedPreview = cache(async (slug: string): Promise<SharedPreview | null> => {
  if (!isValidSlug(slug)) return null
  let link
  try {
    link = await prisma.shareLink.findFirst({
      where: { slug, enabled: true },
      select: { practiceSet: { select: { title: true, type: true, content: true } } },
    })
  } catch (error) {
    // Share table not created yet (migration pending): "link not available".
    if (isMissingTableError(error)) return null
    throw error
  }
  if (!link) return null
  const { title, type } = link.practiceSet
  const content = Array.isArray(link.practiceSet.content) ? (link.practiceSet.content as Record<string, unknown>[]) : []
  const items = content.filter((item) => item && typeof item === "object")

  if (type === "mcq") {
    return {
      type,
      title,
      count: items.length,
      items: items.slice(0, PREVIEW_ITEMS).map((item) => ({
        q: str(item.q),
        opts: Array.isArray(item.opts) ? item.opts.map(str) : [],
      })),
    }
  }
  if (type === "reading") {
    const questionCount = items.reduce((sum, p) => sum + (Array.isArray(p.questions) ? p.questions.length : 0), 0)
    return {
      type,
      title,
      count: questionCount,
      passages: items.length,
      items: items.slice(0, 2).map((p) => ({
        header: str(p.header),
        questions: (Array.isArray(p.questions) ? p.questions : [])
          .slice(0, PREVIEW_ITEMS)
          .map((q) => str((q as Record<string, unknown>)?.text)),
      })),
    }
  }
  if (type === "listening") {
    return {
      type,
      title,
      count: items.length,
      items: items.slice(0, PREVIEW_ITEMS).map((item) => {
        const imageUrl = str(item.imageUrl)
        // Large inline images aren't sent to the preview.
        return imageUrl && !isInlineImage(imageUrl) ? { q: str(item.q), imageUrl } : { q: str(item.q) }
      }),
    }
  }
  return null
})
