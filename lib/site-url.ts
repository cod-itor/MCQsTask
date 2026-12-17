import { headers } from 'next/headers'

/**
 * The origin (scheme + host) the current request came from, e.g.
 * "https://example.vercel.app" or "http://localhost:3000". Used to build auth
 * email links that return to the same deployment (production, preview or local).
 * Supabase only redirects to URLs on its Redirect URLs allow list.
 */
export async function getRequestOrigin(): Promise<string> {
  const h = await headers()
  const origin = h.get('origin')
  if (origin && /^https?:\/\/[^/]+$/i.test(origin)) return origin

  const host = h.get('x-forwarded-host') ?? h.get('host')
  if (host) {
    const proto =
      h.get('x-forwarded-proto') ?? (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? 'http' : 'https')
    return `${proto}://${host}`
  }

  return process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
}

/** Where confirmation emails send people back to. Must not contain a query string:
 *  the "{{ .RedirectTo }}?token_hash=…" email template appends one. */
export async function getEmailConfirmRedirect(): Promise<string> {
  return `${await getRequestOrigin()}/auth/confirm`
}

/** Allows only same-site relative paths ("/home"), never "//evil.com" or full URLs. */
export function safeNextPath(next: string | null | undefined, fallback = '/home'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback
  return next
}
