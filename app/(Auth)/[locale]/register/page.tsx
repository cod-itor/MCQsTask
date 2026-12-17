'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Lock, Mail, User } from 'lucide-react'
import { signup, type AuthActionResult } from '@/lib/actions/auth'
import { Button } from '@/components/ui/button'
import { AuthShell } from '@/components/auth/auth-shell'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { registerSchema, type RegisterFormValues } from '@/lib/validations/auth'
import { startResendCooldown } from '@/lib/resend-cooldown'
import { useT } from '@/lib/i18n/client'
import { rich } from '@/lib/i18n/rich'
import { translateMaybe } from '@/lib/i18n/translate'
import { safeNextPath } from '@/lib/safe-next'
import { useAuthRedirect } from '@/components/auth/use-auth-redirect'

export default function RegisterPage() {
  const t = useT()
  const router = useRouter()
  // Where to go after signing up and in (e.g. a shared set). Read after mount: static page.
  const [next, setNext] = useState<string | null>(null)
  useEffect(() => {
    setNext(safeNextPath(new URLSearchParams(window.location.search).get('next')))
  }, [])
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login'
  const [serverResult, setServerResult] = useState<AuthActionResult | null>(null)
  const [isRedirecting, setIsRedirecting] = useState(false)
  const { redirecting: isSignedInRedirect, go } = useAuthRedirect()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
  })

  const onSubmit = async (data: RegisterFormValues) => {
    setServerResult(null)

    const formData = new FormData()
    formData.append('username', data.username)
    formData.append('email', data.email)
    formData.append('password', data.password)
    formData.append('confirmPassword', data.confirmPassword)
    if (next) formData.append('next', next)

    let result: AuthActionResult
    try {
      result = await signup(formData)
    } catch {
      setServerResult({ error: t('auth.networkError') })
      return
    }

    if (result.error) {
      setServerResult(result)
      return
    }

    // Email confirmation is off in Supabase: the user is already signed in.
    if (result.redirectTo) {
      go(result.redirectTo)
      return
    }

    if (result.success && result.email) {
      // Supabase has just sent the email: start the resend timer, then show the next step.
      startResendCooldown(result.email)
      setIsRedirecting(true)
      router.push(`/verify-email?email=${encodeURIComponent(result.email)}&sent=1`)
    }
  }

  return (
    <AuthShell
      homeLabel={t('nav.brandHome')}
      title={t('auth.register.title')}
      description={t('auth.register.description')}
      footer={rich(t('auth.register.haveAccount'), {
        link: (
          <Link href={loginHref} className="font-medium text-primary underline-offset-4 hover:underline">
            {t('auth.register.signIn')}
          </Link>
        ),
      })}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverResult?.error ? (
          <FormAlert
            action={
              serverResult.code === 'email_registered' && serverResult.email ? (
                <>
                  <Link href={loginHref} className="underline underline-offset-4">
                    {t('auth.register.signIn')}
                  </Link>
                  <Link
                    href={`/verify-email?email=${encodeURIComponent(serverResult.email)}`}
                    className="underline underline-offset-4"
                  >
                    {t('auth.register.resendConfirmation')}
                  </Link>
                </>
              ) : undefined
            }
          >
            {serverResult.error}
          </FormAlert>
        ) : null}

        <FormField
          id="username"
          label={t('auth.register.username')}
          autoComplete="username"
          placeholder={t('auth.register.usernamePlaceholder')}
          icon={User}
          error={translateMaybe(t, errors.username?.message)}
          {...register('username')}
        />

        <FormField
          id="email"
          label={t('auth.email')}
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={t('auth.emailPlaceholder')}
          hint={t('auth.register.emailHint')}
          icon={Mail}
          error={translateMaybe(t, errors.email?.message)}
          {...register('email')}
        />

        <FormField
          id="password"
          label={t('auth.password')}
          type="password"
          autoComplete="new-password"
          placeholder={t('auth.register.passwordPlaceholder')}
          hint={t('auth.register.passwordHint')}
          icon={Lock}
          error={translateMaybe(t, errors.password?.message)}
          {...register('password')}
        />

        <FormField
          id="confirmPassword"
          label={t('auth.register.confirmPassword')}
          type="password"
          autoComplete="new-password"
          placeholder={t('auth.register.confirmPlaceholder')}
          icon={Lock}
          error={translateMaybe(t, errors.confirmPassword?.message)}
          {...register('confirmPassword')}
        />

        <Button
          type="submit"
          size="lg"
          className="h-11 w-full text-base"
          pending={isSubmitting || isRedirecting || isSignedInRedirect}
          pendingText={t('auth.register.pending')}
        >
          {t('auth.register.submit')}
          <ArrowRight aria-hidden="true" />
        </Button>
      </form>
    </AuthShell>
  )
}
