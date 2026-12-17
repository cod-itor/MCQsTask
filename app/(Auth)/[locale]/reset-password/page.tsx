'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { updatePassword, type AuthActionResult } from '@/lib/actions/auth'
import { Button } from '@/components/ui/button'
import { AuthShell } from '@/components/auth/auth-shell'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { resetPasswordSchema, type ResetPasswordFormValues } from '@/lib/validations/auth'
import { useT } from '@/lib/i18n/client'
import { translateMaybe } from '@/lib/i18n/translate'
import { useAuthRedirect } from '@/components/auth/use-auth-redirect'

/**
 * Sets a new password. The proxy only lets signed-in users in (the reset link or code
 * signs the user in); without a session it sends them to /forgot-password?reason=expired.
 */
export default function ResetPasswordPage() {
  const t = useT()
  const [serverResult, setServerResult] = useState<AuthActionResult | null>(null)
  const { redirecting, go } = useAuthRedirect()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    mode: 'onTouched',
  })

  const onSubmit = async (data: ResetPasswordFormValues) => {
    setServerResult(null)
    const formData = new FormData()
    formData.append('password', data.password)
    formData.append('confirmPassword', data.confirmPassword)

    let result: AuthActionResult
    try {
      result = await updatePassword(formData)
    } catch {
      setServerResult({ error: t('auth.networkError') })
      return
    }

    if (!result.success) {
      setServerResult(result)
      return
    }
    toast.success(result.message ?? t('auth.ok.passwordUpdated'))
    go('/mcqs')
  }

  const expired = serverResult?.code === 'session_missing'

  return (
    <AuthShell homeLabel={t('nav.brandHome')} title={t('auth.reset.title')} description={t('auth.reset.description')}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverResult?.error ? (
          <FormAlert
            action={
              expired ? (
                <Link href="/forgot-password" className="underline underline-offset-4">
                  {t('auth.reset.requestNew')}
                </Link>
              ) : undefined
            }
          >
            {serverResult.error}
          </FormAlert>
        ) : null}

        <FormField
          id="password"
          label={t('auth.reset.newPassword')}
          type="password"
          autoComplete="new-password"
          placeholder={t('auth.reset.newPasswordPlaceholder')}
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
          disabled={expired}
          pending={isSubmitting || redirecting}
          pendingText={t('auth.reset.pending')}
        >
          <Check aria-hidden="true" />
          {t('auth.reset.submit')}
        </Button>
      </form>
    </AuthShell>
  )
}
