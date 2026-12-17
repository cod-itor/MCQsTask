/**
 * A "next" path that's safe to redirect to after sign-in: a same-site path only.
 * Rejects absolute URLs, protocol-relative ("//evil.com") and backslash tricks
 * ("/\evil.com"), control characters (browsers drop tabs and newlines, so
 * "/\t/evil.com" becomes "//evil.com"), the same tricks percent-encoded once more
 * ("/%2F/evil.com", "/%09/evil.com"), and very long values.
 * Null means "use the default".
 */
const UNSAFE = /[\u0000-\u001f\u007f\\]/

function isSafePath(value: string): boolean {
  return value.startsWith("/") && !value.startsWith("//") && !UNSAFE.test(value)
}

export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string") return null
  if (value.length === 0 || value.length > 200) return null
  if (!isSafePath(value)) return null
  let decoded: string
  try {
    decoded = decodeURIComponent(value)
  } catch {
    return null
  }
  if (!isSafePath(decoded)) return null
  return value
}
