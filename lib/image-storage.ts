// Shared helpers for practice images kept in Supabase Storage.
// Pure functions only: used by the browser, server actions, the one-off
// migration script and tests.
//
// Images used to be stored as base64 data URLs inside PracticeSet.content.
// New images are uploaded to the public `practice-images` bucket as
// `<userId>/<sha256>.<ext>` and the content stores the public URL. Old base64
// images keep working everywhere: every reader just treats the value as an <img> src.

export const IMAGE_BUCKET = "practice-images"

/** Content fields that hold an image. */
export const IMAGE_KEYS = ["imageUrl", "originalImageUrl"] as const

const DATA_IMAGE_RE = /^data:(image\/(?:png|jpe?g|gif|webp));base64,([A-Za-z0-9+/=\s]+)$/i
const PUBLIC_PATH_MARKER = `/storage/v1/object/public/${IMAGE_BUCKET}/`

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
}

/** True for a base64 image data URL (the legacy way images were stored). */
export function isInlineImage(value: unknown): value is string {
  return typeof value === "string" && DATA_IMAGE_RE.test(value.trim())
}

/** Splits a base64 image data URL into its type, extension and bytes. */
export function decodeInlineImage(dataUrl: string): { mime: string; ext: string; bytes: Uint8Array } | null {
  const match = DATA_IMAGE_RE.exec(dataUrl.trim())
  if (!match) return null
  const mime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase()
  const base64 = match[2].replace(/\s/g, "")
  let bytes: Uint8Array
  if (typeof Buffer !== "undefined") {
    bytes = new Uint8Array(Buffer.from(base64, "base64"))
  } else {
    const binary = atob(base64)
    bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  }
  return { mime, ext: EXT_BY_MIME[mime] ?? "jpg", bytes }
}

export function extensionForMime(mime: string): string {
  return EXT_BY_MIME[mime.toLowerCase()] ?? "jpg"
}

/** Object name for an image: content-addressed, so the same image is stored once per user. */
export function imageObjectPath(userId: string, sha256Hex: string, ext: string): string {
  return `${userId}/${sha256Hex}.${ext}`
}

/** The object path inside our bucket for a public Storage URL, or null for anything else. */
export function storagePathFromUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  const index = value.indexOf(PUBLIC_PATH_MARKER)
  if (index === -1 || !/^https?:\/\//i.test(value)) return null
  const path = value.slice(index + PUBLIC_PATH_MARKER.length).split(/[?#]/)[0]
  try {
    const decoded = decodeURIComponent(path)
    // Never let a crafted URL point outside a user folder.
    if (!decoded || decoded.includes("..") || decoded.startsWith("/")) return null
    return decoded
  } catch {
    return null
  }
}

function eachImageValue(content: unknown, visit: (value: string) => void) {
  if (!Array.isArray(content)) return
  for (const item of content) {
    if (!item || typeof item !== "object") continue
    for (const key of IMAGE_KEYS) {
      const value = (item as Record<string, unknown>)[key]
      if (typeof value === "string") visit(value)
    }
  }
}

/** Every Storage object path referenced by a set's content. */
export function collectStoragePaths(content: unknown): Set<string> {
  const paths = new Set<string>()
  eachImageValue(content, (value) => {
    const path = storagePathFromUrl(value)
    if (path) paths.add(path)
  })
  return paths
}

/** Every distinct base64 image in a set's content. */
export function collectInlineImages(content: unknown): string[] {
  const found = new Set<string>()
  eachImageValue(content, (value) => {
    if (isInlineImage(value)) found.add(value)
  })
  return [...found]
}

/**
 * Objects that can be deleted after some content was removed: owned by the user
 * (in their folder) and not referenced by any content that is still kept.
 */
export function orphanedPaths(userId: string, removed: unknown[], kept: unknown[]): string[] {
  const stillUsed = new Set<string>()
  for (const content of kept) collectStoragePaths(content).forEach((p) => stillUsed.add(p))
  const result = new Set<string>()
  for (const content of removed) {
    collectStoragePaths(content).forEach((p) => {
      if (p.startsWith(`${userId}/`) && !stillUsed.has(p)) result.add(p)
    })
  }
  return [...result]
}

/** Replaces image values in a set's content using `map` (unknown values are kept). */
export function replaceImageValues<T>(content: T[], map: Map<string, string>): T[] {
  return content.map((item) => {
    if (!item || typeof item !== "object") return item
    let changed = false
    const next: Record<string, unknown> = { ...(item as Record<string, unknown>) }
    for (const key of IMAGE_KEYS) {
      const value = next[key]
      if (typeof value === "string" && map.has(value)) {
        next[key] = map.get(value)
        changed = true
      }
    }
    return (changed ? next : item) as T
  })
}

export function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  let hex = ""
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0")
  return hex
}

/** SHA-256 of the bytes as hex (Web Crypto: works in browsers, Node 18+ and edge). */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes as BufferSource)
  return toHex(digest)
}

/** Storage reports an existing object as 409 / "Duplicate" / "already exists". */
export function isAlreadyExistsError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const e = error as { statusCode?: unknown; status?: unknown; message?: unknown; error?: unknown }
  const text = `${e.message ?? ""} ${e.error ?? ""}`.toLowerCase()
  return String(e.statusCode) === "409" || e.status === 409 || text.includes("duplicate") || text.includes("already exists")
}

/**
 * The content as it will be sent to the server once its base64 images are
 * uploaded to Storage (each replaced by a URL-sized placeholder). Used for the
 * request-size check before saving.
 */
export function withoutInlineImages<T>(content: T[]): T[] {
  const placeholder = "https://x.supabase.co/storage/v1/object/public/practice-images/" + "0".repeat(110) + ".jpg"
  const map = new Map(collectInlineImages(content).map((value) => [value, placeholder]))
  return replaceImageValues(content, map)
}
