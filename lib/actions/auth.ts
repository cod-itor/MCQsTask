'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import prisma from '@/lib/prisma'
import { loginSchema, registerSchema } from '@/lib/validations/auth'
import { getEmailConfirmRedirect } from '@/lib/site-url'
import { parseRetryAfterSeconds } from '@/lib/auth-errors'
import { safeNextPath } from '@/lib/safe-next'
import { getT } from '@/lib/i18n/server'
import { isMessageKey } from '@/lib/i18n/translate'

export type AuthActionResult = {
  error?: string
  /** Machine-readable reason, so the UI can offer the right next step. */
  code?: 'email_not_confirmed' | 'email_registered' | 'rate_limited'
  email?: string
  retryAfter?: number
  success?: boolean
  message?: string
}

const isRateLimited = (error: { status?: number; code?: string }) =>
  error.status === 429 ||
  error.code === 'over_email_send_rate_limit' ||
  error.code === 'over_request_rate_limit'

export async function login(formData: FormData): Promise<AuthActionResult | undefined> {
  const t = await getT()
  // Where to go after signing in (e.g. back to a shared set): same-site paths only.
  const next = safeNextPath(formData.get('next'))
  try {
    const supabase = await createClient()

    const email = formData.get('email') as string
    const password = formData.get('password') as string

    const validation = loginSchema.safeParse({ email, password })
    if (!validation.success) {
      return { error: t('auth.err.invalidCredentials') }
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: validation.data.email,
      password: validation.data.password,
    })

    if (error) {
      if (error.code === 'email_not_confirmed' || error.message.includes('Email not confirmed')) {
        return {
          error: t('auth.err.notConfirmed'),
          code: 'email_not_confirmed',
          email: validation.data.email,
        }
      }
      if (error.code === 'invalid_credentials') {
        return { error: t('auth.err.incorrectCredentials') }
      }
      if (isRateLimited(error)) {
        return { error: t('auth.err.tooManySignIns'), code: 'rate_limited' }
      }
      console.error('Sign-in failed:', error.code, error.message)
      return { error: t('auth.err.signInFailed') }
    }
  } catch (e: any) {
    if (e?.message === 'NEXT_REDIRECT') throw e;
    // Log the details on the server; show a friendly message to the user.
    console.error('Sign-in exception:', e)
    return { error: t('auth.err.generic') }
  }

  revalidatePath('/', 'layout')
  redirect(next ?? '/home?logged_in=true')
}

export async function signup(formData: FormData): Promise<AuthActionResult | undefined> {
  const t = await getT()
  const next = safeNextPath(formData.get('next'))
  let signedInImmediately = false
  try {
    const supabase = await createClient()

    const username = formData.get('username') as string
    const email = formData.get('email') as string
    const password = formData.get('password') as string
    const confirmPassword = formData.get('confirmPassword') as string

    const validation = registerSchema.safeParse({
      username,
      email,
      password,
      confirmPassword,
    })

    if (!validation.success) {
      const message = validation.error.errors[0]?.message
      return { error: isMessageKey(message) ? t(message) : t('auth.err.invalidRegistration') }
    }

    const validData = validation.data

    // Usernames are unique regardless of case ("QA User" = "qa user"); they are still
    // stored and shown exactly as typed.
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: validData.username, mode: 'insensitive' } },
          { email: { equals: validData.email, mode: 'insensitive' } }
        ]
      }
    })

    if (existingUser) {
      if (existingUser.username?.toLowerCase() === validData.username.toLowerCase()) {
        return { error: t('auth.err.usernameTaken') }
      }
      if (existingUser.email.toLowerCase() === validData.email) {
        // The account may still be unconfirmed: offer a new confirmation email
        // instead of a dead end.
        return {
          error: t('auth.err.emailRegistered'),
          code: 'email_registered',
          email: validData.email,
        }
      }
    }

    const { data, error } = await supabase.auth.signUp({
      email: validData.email,
      password: validData.password,
      options: {
        // Bring the user back to this deployment (production, preview or local).
        emailRedirectTo: await getEmailConfirmRedirect(),
        data: {
          username: validData.username,
        }
      }
    })

    if (error) {
      if (error.code === 'user_already_exists' || error.code === 'email_exists') {
        return {
          error: t('auth.err.emailRegistered'),
          code: 'email_registered',
          email: validData.email,
        }
      }
      if (error.code === 'weak_password') {
        return { error: error.message || t('auth.err.weakPassword') }
      }
      if (isRateLimited(error)) {
        return {
          error: t('auth.err.tooManySignUps'),
          code: 'rate_limited',
          retryAfter: parseRetryAfterSeconds(error.message) ?? undefined,
        }
      }
      if (error.code === 'email_address_invalid') {
        return { error: t('auth.err.invalidEmail') }
      }
      if (error.code === 'email_address_not_authorized') {
        return { error: t('auth.err.cantSendConfirmation') }
      }
      console.error('Sign-up failed:', error.code, error.message)
      return { error: t('auth.err.signUpFailed') }
    }

    // Supabase returns a user without identities when the email already belongs to
    // an account. No email is sent in that case, so don't say "check your email".
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      return {
        error: t('auth.err.emailRegistered'),
        code: 'email_registered',
        email: validData.email,
      }
    }

    if (data.user) {
      try {
        await prisma.user.upsert({
          where: { id: data.user.id },
          update: { email: data.user.email!, username: validData.username },
          create: { id: data.user.id, email: data.user.email!, username: validData.username }
        })
      } catch (e: any) {
        console.error("Prisma upsert error:", e)
        // We don't return an error here to prevent blocking the user if they successfully signed up in Supabase
      }
    }

    // "Confirm email" turned off in Supabase: the user is already signed in.
    if (data.session) {
      signedInImmediately = true
    } else {
      return {
        success: true,
        email: validData.email,
        message: t('auth.ok.accountCreated'),
      }
    }
  } catch (e: any) {
    if (e?.message === 'NEXT_REDIRECT') throw e;
    // Log the details on the server; show a friendly message to the user.
    console.error("Action exception:", e)
    return { error: t('auth.err.generic') }
  }

  if (signedInImmediately) {
    revalidatePath('/', 'layout')
    redirect(next ?? '/home?logged_in=true')
  }
}

/** Sends the sign-up confirmation email again. */
export async function resendConfirmation(email: string): Promise<AuthActionResult> {
  const t = await getT()
  const parsed = loginSchema.shape.email.safeParse(email)
  if (!parsed.success) {
    const message = parsed.error.errors[0]?.message
    return { error: isMessageKey(message) ? t(message) : t('auth.v.emailInvalid') }
  }

  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: parsed.data,
      options: { emailRedirectTo: await getEmailConfirmRedirect() },
    })

    if (error) {
      if (isRateLimited(error)) {
        const retryAfter = parseRetryAfterSeconds(error.message) ?? 60
        return {
          error: t('auth.err.waitSeconds', { seconds: retryAfter }),
          code: 'rate_limited',
          retryAfter,
        }
      }
      if (error.code === 'email_address_not_authorized') {
        return { error: t('auth.err.cantSendEmail') }
      }
      console.error('Resend confirmation failed:', error.code, error.message)
      return { error: t('auth.err.sendFailed') }
    }

    // Supabase doesn't say whether the address needed confirming (privacy), so
    // the message doesn't promise more than we know.
    return {
      success: true,
      email: parsed.data,
      message: t('auth.ok.resent', { email: parsed.data }),
    }
  } catch (e) {
    console.error('Resend confirmation exception:', e)
    return { error: t('auth.err.generic') }
  }
}

/** Confirms the account with the code from the confirmation email, then signs in. */
export async function verifySignupCode(email: string, token: string): Promise<AuthActionResult | undefined> {
  const t = await getT()
  const parsedEmail = loginSchema.shape.email.safeParse(email)
  if (!parsedEmail.success) {
    return { error: t('auth.err.enterSignupEmail') }
  }
  const code = String(token ?? '').replace(/\s+/g, '')
  if (!/^\d{6,10}$/.test(code)) {
    return { error: t('auth.err.enterCode') }
  }

  try {
    const supabase = await createClient()
    // Type "email" verifies the code sent in sign-up confirmation emails.
    const { error } = await supabase.auth.verifyOtp({ email: parsedEmail.data, token: code, type: 'email' })
    if (error) {
      if (isRateLimited(error)) {
        return { error: t('auth.err.tooManyAttempts'), code: 'rate_limited' }
      }
      if (error.code === 'otp_expired' || /expired|invalid/i.test(error.message)) {
        return { error: t('auth.err.codeInvalid') }
      }
      console.error('Verify code failed:', error.code, error.message)
      return { error: t('auth.err.codeCheckFailed') }
    }
  } catch (e: any) {
    if (e?.message === 'NEXT_REDIRECT') throw e;
    console.error('Verify code exception:', e)
    return { error: t('auth.err.generic') }
  }

  revalidatePath('/', 'layout')
  redirect('/home?verified=1')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}
