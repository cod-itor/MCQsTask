import type { MessageKey } from '@/lib/i18n/translate'

/** Seconds to wait, when Supabase says "...you can only request this after N seconds". */
export function parseRetryAfterSeconds(message: string | undefined): number | null {
  const match = message?.match(/after (\d+) seconds?/i)
  return match ? Number(match[1]) : null
}

/** Friendly reasons for /login?verify_error=… (from the email confirmation link), as dictionary keys. */
export const VERIFY_ERROR_MESSAGES = {
  // Supabase reports forged and expired links the same way, so one message covers both.
  expired: 'auth.verifyError.invalid',
  invalid: 'auth.verifyError.invalid',
  other_device: 'auth.verifyError.otherDevice',
} as const satisfies Record<string, MessageKey>

/** Friendly reasons for /forgot-password?reason=… (a password reset link that can't be used). */
export const RESET_LINK_ERROR_MESSAGES = {
  expired: 'auth.forgot.reason.expired',
  invalid: 'auth.forgot.reason.expired',
  other_device: 'auth.forgot.reason.otherDevice',
} as const satisfies Record<string, MessageKey>

export type LinkErrorReason = keyof typeof RESET_LINK_ERROR_MESSAGES

/** The page that sets a new password after a reset link or code. */
export const RESET_PASSWORD_PATH = '/reset-password'

/** True when an email link is a password reset (type=recovery, or it returns to /reset-password). */
export function isRecoveryLink(type: string | null, next: string | null): boolean {
  if (type === 'recovery') return true
  if (!next) return false
  const path = next.split(/[?#]/)[0]
  return path === RESET_PASSWORD_PATH
}

/** Supabase's error_code for a link (e.g. "otp_expired") as one of our reasons. */
export function linkErrorReason(errorCode: string | null | undefined): 'expired' | 'invalid' {
  return errorCode === 'otp_expired' ? 'expired' : 'invalid'
}

/**
 * Where /auth/confirm sends people when an email link can't be used: password reset
 * links go back to /forgot-password (to request a new one), others to /login.
 */
export function linkFailureRedirect(
  recovery: boolean,
  reason: LinkErrorReason
): { path: string; params: Record<string, string> } {
  return recovery
    ? { path: '/forgot-password', params: { reason } }
    : { path: '/login', params: { verify_error: reason } }
}

/**
 * How a password reset request was rate limited, if it was.
 * - "account": the per-address email limit (e.g. "only request this after N seconds").
 *   Supabase applies it only to addresses that have an account, so telling the user
 *   would reveal that the account exists: the form shows its usual message instead.
 * - "request": a limit on requests (per IP), the same for every address: safe to show.
 */
export function resetRateLimitKind(error: { status?: number; code?: string }): 'account' | 'request' | null {
  if (error.code === 'over_email_send_rate_limit') return 'account'
  if (error.code === 'over_request_rate_limit' || error.status === 429) return 'request'
  return null
}
