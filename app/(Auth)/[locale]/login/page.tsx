'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Lock, Mail } from 'lucide-react'
import { login, type AuthActionResult } from '@/lib/actions/auth'
import { Button } from '@/components/ui/button'
import { AuthShell } from '@/components/auth/auth-shell'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { loginSchema, type LoginFormValues } from '@/lib/validations/auth'
import { VERIFY_ERROR_MESSAGES } from '@/lib/auth-errors'
import { useT } from '@/lib/i18n/client'
import { rich } from '@/lib/i18n/rich'
import { translateMaybe } from '@/lib/i18n/translate'
import { safeNextPath } from '@/lib/safe-next'
import { clearOfflineSets } from '@/lib/offline/store'
import { useAuthRedirect } from '@/components/auth/use-auth-redirect'

const verifyEmailHref = (email?: string) =>
  email ? `/verify-email?email=${encodeURIComponent(email)}` : '/verify-email'

const forgotPasswordHref = (email?: string) => {
  const value = email?.trim()
  return value ? `/forgot-password?email=${encodeURIComponent(value)}` : '/forgot-password'
}

/** The safe "next" path from the query string (read after mount; the page is static). */
function useNextPath() {
  const [next, setNext] = useState<string | null>(null)
  useEffect(() => {
    setNext(safeNextPath(new URLSearchParams(window.location.search).get('next')))
  }, [])
  return next
}

function LoginForm() {
  const t = useT()
  const next = useNextPath()
  // Read the query string after mount instead of useSearchParams, so the form is
  // part of the static HTML and paints immediately.
  const [searchParams, setSearchParams] = useState<URLSearchParams | null>(null)
  useEffect(() => {
    setSearchParams(new URLSearchParams(window.location.search))
  }, [])
  const [serverResult, setServerResult] = useState<AuthActionResult | null>(null)
  const { redirecting, go } = useAuthRedirect()

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
  })
  const typedEmail = useWatch({ control, name: 'email' })

  // Messages from links into this page (an expired session or a confirmation link).
  const reason = searchParams?.get('reason') ?? null
  const verifyError = searchParams?.get('verify_error') ?? null
  const pageMessage =
    reason === 'session_expired'
      ? { variant: 'info' as const, text: t('auth.login.sessionExpired') }
      : verifyError
        ? {
            variant: 'error' as const,
            text: t(VERIFY_ERROR_MESSAGES[verifyError as keyof typeof VERIFY_ERROR_MESSAGES] ?? VERIFY_ERROR_MESSAGES.invalid),
          }
        : null

  const onSubmit = async (data: LoginFormValues) => {
    setServerResult(null)

    const formData = new FormData()
    formData.append('email', data.email)
    formData.append('password', data.password)
    if (next) formData.append('next', next)

    let result: AuthActionResult
    try {
      result = await login(formData)
    } catch {
      // The action never answered (offline, or the server is down): let the user try again.
      setServerResult({ error: t('auth.networkError') })
      return
    }

    if (result.success) {
      go(result.redirectTo)
    } else {
      setServerResult(result)
    }
  }

  // While redirecting after a successful sign-in, keep showing the pending state.
  const isPending = isSubmitting || redirecting

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {pageMessage && !serverResult ? (
        <FormAlert
          variant={pageMessage.variant}
          action={
            verifyError ? (
              <Link href={verifyEmailHref()} className="underline underline-offset-4">
                {t('auth.login.newConfirmEmail')}
              </Link>
            ) : undefined
          }
        >
          {pageMessage.text}
        </FormAlert>
      ) : null}

      {serverResult?.error ? (
        <FormAlert
          action={
            serverResult.code === 'email_not_confirmed' ? (
              <Link href={verifyEmailHref(serverResult.email)} className="underline underline-offset-4">
                {t('auth.login.resendOrCode')}
              </Link>
            ) : undefined
          }
        >
          {serverResult.error}
        </FormAlert>
      ) : null}

      <FormField
        id="email"
        label={t('auth.email')}
        type="email"
        autoComplete="email"
        inputMode="email"
        placeholder={t('auth.emailPlaceholder')}
        icon={Mail}
        error={translateMaybe(t, errors.email?.message)}
        {...register('email')}
      />

      <FormField
        id="password"
        label={t('auth.password')}
        type="password"
        autoComplete="current-password"
        placeholder={t('auth.login.passwordPlaceholder')}
        icon={Lock}
        error={translateMaybe(t, errors.password?.message)}
        labelAction={
          // Carries over the email typed above, so it doesn't have to be typed again.
          <Link
            href={forgotPasswordHref(typedEmail)}
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('auth.login.forgot')}
          </Link>
        }
        {...register('password')}
      />

      <Button type="submit" size="lg" className="h-11 w-full text-base" pending={isPending} pendingText={t('auth.login.pending')}>
        {t('auth.login.submit')}
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  )
}

export default function LoginPage() {
  const t = useT()
  const next = useNextPath()
  // Only signed-out visitors see this page: saved offline copies must not outlive the session.
  useEffect(() => {
    void clearOfflineSets()
  }, [])
  return (
    <AuthShell
      homeLabel={t('nav.brandHome')}
      title={t('auth.login.title')}
      description={t('auth.login.description')}
      footer={rich(t('auth.login.noAccount'), {
        link: (
          <Link
            href={next ? `/register?next=${encodeURIComponent(next)}` : '/register'}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('auth.login.createOne')}
          </Link>
        ),
      })}
    >
      <LoginForm />
    </AuthShell>
  )
}
