/**
 * A "next" path that's safe to redirect to after sign-in: a same-site path only.
 * Rejects absolute URLs, protocol-relative ("//evil.com") and backslash tricks
 * ("/\evil.com"), control characters and very long values. Null means "use the default".
 */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string") return null
  if (value.length === 0 || value.length > 200) return null
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null
  // Control characters (tabs and newlines are ignored by URL parsers) and backslashes.
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return null
  return value
}
