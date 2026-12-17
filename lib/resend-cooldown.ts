/** Seconds Supabase makes people wait between confirmation emails. */
export const RESEND_COOLDOWN_SECONDS = 60

const key = (email: string) => `fastimq:resend-until:${email.trim().toLowerCase()}`

/** Remembers (for this tab) that an email was just sent, so the resend timer survives a refresh. */
export function startResendCooldown(email: string, seconds = RESEND_COOLDOWN_SECONDS) {
  try {
    sessionStorage.setItem(key(email), String(Date.now() + seconds * 1000))
  } catch {
    // Storage blocked: the timer just won't survive a refresh.
  }
}

/** Seconds left before another email can be requested (0 when allowed). */
export function getResendCooldownLeft(email: string): number {
  try {
    const until = Number(sessionStorage.getItem(key(email)) || 0)
    return Math.max(0, Math.ceil((until - Date.now()) / 1000))
  } catch {
    return 0
  }
}
