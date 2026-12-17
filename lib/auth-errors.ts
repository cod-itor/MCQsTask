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
