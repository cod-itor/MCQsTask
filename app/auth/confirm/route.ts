import type { EmailOtpType } from '@supabase/supabase-js'
import { type NextRequest } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { safeNextPath } from '@/lib/safe-next'

const OTP_TYPES: EmailOtpType[] = ['signup', 'email', 'invite', 'magiclink', 'recovery', 'email_change']

/**
 * Handles the link in Supabase confirmation emails.
 *
 * - New template ({{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email):
 *   verifies the token hash here.
 * - Default template ({{ .ConfirmationURL }}): Supabase verifies the email first,
 *   then sends the user here with ?code=… (PKCE), which is exchanged for a session.
 *
 * Success: signed in and sent to /home with a welcome message.
 * Failure: sent to /login with a clear reason and a way to get a new email.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const code = searchParams.get('code')
  // Same-site paths only (strict check: no //, backslashes or encoded tricks).
  const next = safeNextPath(searchParams.get('next')) ?? '/home'

  // redirect() (as in the Supabase docs) keeps the session cookies set during verification.
  const redirectTo = (path: string, params: Record<string, string>): never => {
    const query = new URLSearchParams(params).toString()
    redirect(query ? `${path}${path.includes('?') ? '&' : '?'}${query}` : path)
  }

  // Supabase reports link problems (e.g. an expired link) in the query string.
  const errorCode = searchParams.get('error_code')
  if (errorCode) {
    return redirectTo('/login', { verify_error: errorCode === 'otp_expired' ? 'expired' : 'invalid' })
  }

  const supabase = await createClient()

  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    if (!error) {
      return redirectTo(next, { verified: '1' })
    }
    console.error('Email link verification failed:', error.code, error.message)
    return redirectTo('/login', { verify_error: error.code === 'otp_expired' ? 'expired' : 'invalid' })
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return redirectTo(next, { verified: '1' })
    }
    // Usually the link was opened in another browser or device than the one used to
    // sign up. Supabase has normally confirmed the email by now, so suggest signing in.
    console.error('Email link code exchange failed:', error.code, error.message)
    return redirectTo('/login', { verify_error: 'other_device' })
  }

  return redirectTo('/login', { verify_error: 'invalid' })
}
