/**
 * True when Prisma says a table doesn't exist (P2021): the code was deployed
 * before its migration ran. Features backed by new tables then show an empty
 * or "not available" state instead of an error page.
 */
export function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const { code, meta } = error as { code?: unknown; meta?: { code?: unknown } }
  // P2010: a raw query failed; Postgres 42P01 is "relation does not exist".
  return code === "P2021" || (code === "P2010" && meta?.code === "42P01")
}
