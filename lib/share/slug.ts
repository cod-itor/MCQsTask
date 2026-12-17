// Unguessable slugs for public share links.

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
/** 22 base62 characters ≈ 131 bits of randomness. */
export const SLUG_LENGTH = 22
export const MIN_SLUG_LENGTH = 16

/** A random slug from the platform's cryptographic RNG (unbiased: rejection sampling). */
export function generateSlug(length: number = SLUG_LENGTH): string {
  if (length < MIN_SLUG_LENGTH) throw new Error(`Slug must be at least ${MIN_SLUG_LENGTH} characters`)
  // 62 * 4 = 248: bytes 248-255 are rejected so every character is equally likely.
  const limit = 248
  let slug = ""
  while (slug.length < length) {
    const bytes = new Uint8Array(length * 2)
    globalThis.crypto.getRandomValues(bytes)
    for (const byte of bytes) {
      if (byte >= limit) continue
      slug += ALPHABET[byte % 62]
      if (slug.length === length) break
    }
  }
  return slug
}

/** Cheap shape check before touching the database. */
export function isValidSlug(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9]{16,64}$/.test(value)
}
