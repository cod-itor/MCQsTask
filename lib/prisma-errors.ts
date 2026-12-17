/**
 * True when Prisma says a table doesn't exist (P2021): the code was deployed
 * before its migration ran. Features backed by new tables then show an empty
 * or "not available" state instead of an error page.
 */
export function isMissingTableError(error: unknown): boolean {
  return !!error && typeof error === "object" && (error as { code?: unknown }).code === "P2021"
}
