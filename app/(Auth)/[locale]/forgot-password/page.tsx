'use client'

import { Suspense, useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Mail, MailCheck, RotateCw, Send } from 'lucide-react'
import { REGEXP_ONLY_DIGITS } from 'input-otp'
import { requestPasswordReset, verifyRecoveryCode, type AuthActionResult } from '@/lib/actions/auth'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import { AuthShell } from '@/components/auth/auth-shell'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { forgotPasswordSchema, type ForgotPasswordFormValues } from '@/lib/validations/auth'
import { RESET_LINK_ERROR_MESSAGES } from '@/lib/auth-errors'
import { getResendCooldownLeft, startResendCooldown } from '@/lib/resend-cooldown'
import { useT } from '@/lib/i18n/client'
import { rich } from '@/lib/i18n/rich'
import { translateMaybe } from '@/lib/i18n/translate'
import { useAuthRedirect } from '@/components/auth/use-auth-redirect'

const CODE_LENGTH = 6

const cooldownLeft = (email: string) => (email ? getResendCooldownLeft(email) : 0)

/**
 * Seconds left before another reset email can be requested for this address,
 * restored from this tab's storage and counting down every second. Call refresh()
 * right after starting a new wait.
 */
function useCooldown(email: string) {
  const [cooldown, setCooldown] = useState(() => cooldownLeft(email))
  useEffect(() => {
    const timer = setInterval(() => setCooldown(cooldownLeft(email)), 1000)
    return () => clearInterval(timer)
  }, [email])
  return [cooldown, (forEmail: string) => setCooldown(cooldownLeft(forEmail))] as const
}

function ForgotPassword() {
  const t = useT()
  const searchParams = useSearchParams()
  const reason = searchParams.get('reason')
  const reasonMessage = reason
    ? t(RESET_LINK_ERROR_MESSAGES[reason as keyof typeof RESET_LINK_ERROR_MESSAGES] ?? RESET_LINK_ERROR_MESSAGES.expired)
    : null

  // After a failed reset link Supabase leaves "#error=…" on the URL. The reason is
  // already in ?reason=, so drop the fragment (keeping Next's history state).
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    }
  }, [])

  // The address the link was sent to; set once the request succeeds.
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [lastResult, setResult] = useState<AuthActionResult | null>(null)
  const [isSending, startSend] = useTransition()

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onTouched',
    defaultValues: { email: searchParams.get('email') ?? '' },
  })

  const typedEmail = (useWatch({ control, name: 'email' }) ?? '').trim().toLowerCase()
  const [cooldown, refreshCooldown] = useCooldown(sentTo ?? typedEmail)
  // When the wait is over, the "Please wait N seconds…" message goes away.
  const result = lastResult?.code === 'rate_limited' && cooldown === 0 ? null : lastResult

  const send = (email: string) => {
    setResult(null)
    startSend(async () => {
      try {
        const res = await requestPasswordReset(email)
        setResult(res)
        if (res.success && res.email) {
          startResendCooldown(res.email)
          setSentTo(res.email)
        } else if (res.retryAfter) {
          startResendCooldown(email, res.retryAfter)
        }
        refreshCooldown(res.email ?? email)
      } catch {
        setResult({ error: t('auth.networkError') })
      }
    })
  }

  if (sentTo) {
    return (
      <SentStep
        email={sentTo}
        result={result}
        cooldown={cooldown}
        isSending={isSending}
        onResend={() => send(sentTo)}
        onUseAnother={() => {
          setSentTo(null)
          setResult(null)
        }}
      />
    )
  }

  return (
    <form onSubmit={handleSubmit((data) => send(data.email))} className="space-y-5" noValidate>
      {reasonMessage && !result ? <FormAlert>{reasonMessage}</FormAlert> : null}
      {result?.error ? <FormAlert>{result.error}</FormAlert> : null}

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

      <Button
        type="submit"
        size="lg"
        className="h-11 w-full text-base"
        disabled={cooldown > 0}
        pending={isSending}
        pendingText={t('auth.forgot.pending')}
      >
        <Send aria-hidden="true" />
        {cooldown > 0 ? t('auth.forgot.resendIn', { seconds: cooldown }) : t('auth.forgot.submit')}
      </Button>
    </form>
  )
}

/** After the request: the same message whether or not the account exists, a resend, and the code box. */
function SentStep({
  email,
  result,
  cooldown,
  isSending,
  onResend,
  onUseAnother,
}: {
  email: string
  result: AuthActionResult | null
  cooldown: number
  isSending: boolean
  onResend: () => void
  onUseAnother: () => void
}) {
  const t = useT()
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [isVerifying, startVerify] = useTransition()
  const { redirecting, go } = useAuthRedirect()

  const submitCode = (value: string) => {
    setCodeError(null)
    if (value.length !== CODE_LENGTH) {
      setCodeError(t('auth.verify.enterAllDigits', { count: CODE_LENGTH }))
      return
    }
    startVerify(async () => {
      try {
        const res = await verifyRecoveryCode(email, value)
        if (res.success) {
          // Signed in by the code: open the reset form.
          go(res.redirectTo, '/reset-password')
        } else {
          setCodeError(res.error ?? t('auth.err.generic'))
          setCode('')
        }
      } catch {
        setCodeError(t('auth.networkError'))
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <MailCheck className="size-6" aria-hidden="true" />
        </span>
        <p className="text-sm font-medium [overflow-wrap:anywhere] text-foreground">{email}</p>
      </div>

      {result?.error ? <FormAlert>{result.error}</FormAlert> : null}
      {result?.success ? <FormAlert variant="success">{result.message}</FormAlert> : null}

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-11 w-full"
        onClick={onResend}
        disabled={cooldown > 0}
        pending={isSending}
        pendingText={t('auth.forgot.pending')}
      >
        <RotateCw aria-hidden="true" />
        {cooldown > 0 ? t('auth.forgot.resendIn', { seconds: cooldown }) : t('auth.forgot.resend')}
      </Button>

      <div className="flex items-center gap-3 text-xs tracking-wide text-muted-foreground uppercase">
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
        {t('auth.forgot.orCode')}
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
      </div>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          submitCode(code)
        }}
      >
        <div className="flex flex-col items-center gap-3">
          <Label htmlFor="otp" className="text-center text-sm font-normal text-muted-foreground">
            {t('auth.forgot.codeLabel', { count: CODE_LENGTH })}
          </Label>
          <InputOTP
            id="otp"
            maxLength={CODE_LENGTH}
            pattern={REGEXP_ONLY_DIGITS}
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(value) => {
              setCode(value)
              setCodeError(null)
            }}
            onComplete={(value: string) => submitCode(value)}
            disabled={isVerifying || redirecting}
            aria-invalid={codeError ? true : undefined}
            aria-describedby={codeError ? 'otp-error' : undefined}
          >
            <InputOTPGroup>
              {Array.from({ length: CODE_LENGTH }, (_, i) => (
                <InputOTPSlot key={i} index={i} aria-invalid={codeError ? true : undefined} />
              ))}
            </InputOTPGroup>
          </InputOTP>
          {codeError ? (
            <p id="otp-error" role="alert" className="text-center text-xs font-medium text-destructive dark:text-red-400">
              {codeError}
            </p>
          ) : null}
        </div>
        <Button type="submit" size="lg" className="h-11 w-full text-base" pending={isVerifying || redirecting} pendingText={t('auth.forgot.verifying')}>
          {t('auth.forgot.codeSubmit')}
        </Button>
      </form>

      <button
        type="button"
        onClick={onUseAnother}
        className="mx-auto block text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        {t('auth.forgot.useAnother')}
      </button>
    </div>
  )
}

export default function ForgotPasswordPage() {
  const t = useT()
  return (
    <AuthShell
      homeLabel={t('nav.brandHome')}
      title={t('auth.forgot.title')}
      description={t('auth.forgot.description')}
      footer={rich(t('auth.forgot.remembered'), {
        link: (
          <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
            {t('auth.forgot.backToSignIn')}
          </Link>
        ),
      })}
    >
      {/* useSearchParams needs a Suspense boundary on a statically rendered page. */}
      <Suspense fallback={<div className="h-56" aria-hidden="true" />}>
        <ForgotPassword />
      </Suspense>
    </AuthShell>
  )
}
