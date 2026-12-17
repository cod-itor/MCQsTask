'use client'

import { Suspense, useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { MailCheck, Mail, RotateCw } from 'lucide-react'
import { REGEXP_ONLY_DIGITS } from 'input-otp'
import { resendConfirmation, verifySignupCode, type AuthActionResult } from '@/lib/actions/auth'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import { AuthShell } from '@/components/auth/auth-shell'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { getResendCooldownLeft, startResendCooldown } from '@/lib/resend-cooldown'
import { useT } from '@/lib/i18n/client'
import { rich } from '@/lib/i18n/rich'
import { useAuthRedirect } from '@/components/auth/use-auth-redirect'

const CODE_LENGTH = 6

function VerifyEmail() {
  const t = useT()
  const searchParams = useSearchParams()
  const initialEmail = searchParams.get('email') ?? ''
  const justSent = searchParams.get('sent') === '1'

  const [email, setEmail] = useState(initialEmail)
  const [emailError, setEmailError] = useState<string | undefined>()
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [resendResult, setResendResult] = useState<AuthActionResult | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [isResending, startResend] = useTransition()
  const [isVerifying, startVerify] = useTransition()
  const { redirecting, go } = useAuthRedirect()

  // Resend timer: restored from this tab's storage, then counts down every second.
  useEffect(() => {
    if (!email) return
    setCooldown(getResendCooldownLeft(email))
    const timer = setInterval(() => setCooldown(getResendCooldownLeft(email)), 1000)
    return () => clearInterval(timer)
  }, [email])

  // When the wait is over, remove the "Please wait N seconds…" message.
  useEffect(() => {
    if (cooldown === 0 && resendResult?.code === 'rate_limited') {
      setResendResult(null)
    }
  }, [cooldown, resendResult])

  const handleResend = () => {
    setResendResult(null)
    if (!email) {
      setEmailError(t('auth.verify.enterEmail'))
      return
    }
    startResend(async () => {
      try {
        const result = await resendConfirmation(email)
        setResendResult(result)
        if (result.success) {
          startResendCooldown(email)
          setCooldown(getResendCooldownLeft(email))
        } else if (result.retryAfter) {
          startResendCooldown(email, result.retryAfter)
          setCooldown(getResendCooldownLeft(email))
        }
      } catch {
        setResendResult({ error: t('auth.networkError') })
      }
    })
  }

  const submitCode = (value: string) => {
    setCodeError(null)
    if (!email) {
      setEmailError(t('auth.verify.enterEmail'))
      return
    }
    if (value.length !== CODE_LENGTH) {
      setCodeError(t('auth.verify.enterAllDigits', { count: CODE_LENGTH }))
      return
    }
    startVerify(async () => {
      try {
        const result = await verifySignupCode(email, value)
        if (result.success) {
          go(result.redirectTo)
        } else {
          setCodeError(result.error ?? t('auth.err.generic'))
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
        {initialEmail ? (
          <p className="text-sm text-pretty text-muted-foreground">
            {rich(justSent ? t('auth.verify.sentTo') : t('auth.verify.goesTo'), {
              email: <span className="font-medium [overflow-wrap:anywhere] text-foreground">{initialEmail}</span>,
            })}
          </p>
        ) : (
          <p className="text-sm text-pretty text-muted-foreground">
            {t('auth.verify.enterEmailIntro')}
          </p>
        )}
      </div>

      {!initialEmail ? (
        <FormField
          id="email"
          label={t('auth.email')}
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={t('auth.emailPlaceholder')}
          icon={Mail}
          value={email}
          error={emailError}
          onChange={(e) => {
            setEmail(e.target.value.trim().toLowerCase())
            setEmailError(undefined)
          }}
        />
      ) : null}

      {resendResult?.error ? <FormAlert>{resendResult.error}</FormAlert> : null}
      {resendResult?.success ? <FormAlert variant="success">{resendResult.message}</FormAlert> : null}

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-11 w-full"
        onClick={handleResend}
        disabled={cooldown > 0}
        pending={isResending}
        pendingText={t('auth.verify.sending')}
      >
        <RotateCw aria-hidden="true" />
        {cooldown > 0 ? t('auth.verify.resendIn', { seconds: cooldown }) : t('auth.verify.resend')}
      </Button>

      <div className="flex items-center gap-3 text-xs tracking-wide text-muted-foreground uppercase">
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
        {t('auth.verify.orCode')}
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
            {t('auth.verify.codeLabel', { count: CODE_LENGTH })}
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
        <Button type="submit" size="lg" className="h-11 w-full text-base" pending={isVerifying || redirecting} pendingText={t('auth.verify.verifying')}>
          {t('auth.verify.submit')}
        </Button>
      </form>
    </div>
  )
}

export default function VerifyEmailPage() {
  const t = useT()
  return (
    <AuthShell
      homeLabel={t('nav.brandHome')}
      title={t('auth.verify.title')}
      footer={rich(t('auth.verify.wrongAddress'), {
        signUp: (
          <Link href="/register" className="font-medium text-primary underline-offset-4 hover:underline">
            {t('auth.verify.signUpAgain')}
          </Link>
        ),
        signIn: (
          <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
            {t('auth.verify.backToSignIn')}
          </Link>
        ),
      })}
    >
      {/* useSearchParams needs a Suspense boundary on a statically rendered page. */}
      <Suspense fallback={<div className="h-96" aria-hidden="true" />}>
        <VerifyEmail />
      </Suspense>
    </AuthShell>
  )
}
