import { describe, expect, it } from "vitest"
import {
  RESET_LINK_ERROR_MESSAGES,
  isRecoveryLink,
  linkErrorReason,
  linkFailureRedirect,
  parseRetryAfterSeconds,
  resetRateLimitKind,
} from "@/lib/auth-errors"
import { forgotPasswordSchema, registerSchema, resetPasswordSchema } from "@/lib/validations/auth"
import { STATIC_LOCALIZED_PATHS } from "@/lib/i18n/config"

describe("isRecoveryLink", () => {
  it("is true for type=recovery links (token hash template)", () => {
    expect(isRecoveryLink("recovery", null)).toBe(true)
    expect(isRecoveryLink("recovery", "/mcqs")).toBe(true)
  })

  it("is true when the link returns to /reset-password (default template, PKCE code)", () => {
    expect(isRecoveryLink(null, "/reset-password")).toBe(true)
    expect(isRecoveryLink(null, "/reset-password?x=1")).toBe(true)
  })

  it("is false for sign-up confirmation links", () => {
    expect(isRecoveryLink("email", null)).toBe(false)
    expect(isRecoveryLink("signup", "/mcqs")).toBe(false)
    expect(isRecoveryLink(null, "/s/abc")).toBe(false)
    expect(isRecoveryLink(null, "/reset-passwordx")).toBe(false)
    expect(isRecoveryLink(null, null)).toBe(false)
  })
})

describe("linkErrorReason", () => {
  it("maps Supabase error codes", () => {
    expect(linkErrorReason("otp_expired")).toBe("expired")
    expect(linkErrorReason("bad_code_verifier")).toBe("invalid")
    expect(linkErrorReason(null)).toBe("invalid")
  })
})

describe("linkFailureRedirect", () => {
  it("sends failed reset links back to /forgot-password", () => {
    expect(linkFailureRedirect(true, "expired")).toEqual({ path: "/forgot-password", params: { reason: "expired" } })
    expect(linkFailureRedirect(true, "other_device")).toEqual({
      path: "/forgot-password",
      params: { reason: "other_device" },
    })
  })

  it("sends failed confirmation links to /login as before", () => {
    expect(linkFailureRedirect(false, "invalid")).toEqual({ path: "/login", params: { verify_error: "invalid" } })
  })

  it("has a message for every reason", () => {
    for (const reason of ["expired", "invalid", "other_device"] as const) {
      expect(RESET_LINK_ERROR_MESSAGES[reason]).toMatch(/^auth\.forgot\.reason\./)
    }
  })
})

describe("parseRetryAfterSeconds", () => {
  it("reads the wait from Supabase's rate-limit message", () => {
    expect(parseRetryAfterSeconds("For security purposes, you can only request this after 42 seconds.")).toBe(42)
    expect(parseRetryAfterSeconds("Email rate limit exceeded")).toBeNull()
  })
})

describe("resetRateLimitKind", () => {
  it("hides the per-address email limit (it only hits existing accounts)", () => {
    expect(resetRateLimitKind({ status: 429, code: "over_email_send_rate_limit" })).toBe("account")
  })

  it("shows request limits that apply to everyone", () => {
    expect(resetRateLimitKind({ status: 429, code: "over_request_rate_limit" })).toBe("request")
    expect(resetRateLimitKind({ status: 429 })).toBe("request")
  })

  it("ignores other errors", () => {
    expect(resetRateLimitKind({ status: 500, code: "unexpected_failure" })).toBeNull()
  })
})

describe("forgotPasswordSchema", () => {
  it("normalises the address and keeps the Gmail rule", () => {
    expect(forgotPasswordSchema.parse({ email: "  Ann@Gmail.com " })).toEqual({ email: "ann@gmail.com" })
    expect(forgotPasswordSchema.safeParse({ email: "ann@example.com" }).success).toBe(false)
    expect(forgotPasswordSchema.safeParse({ email: "" }).success).toBe(false)
  })
})

describe("resetPasswordSchema", () => {
  const firstError = (data: unknown) => {
    const r = resetPasswordSchema.safeParse(data)
    return r.success ? null : r.error.errors[0]?.message
  }

  it("accepts a strong password that matches", () => {
    expect(firstError({ password: "NewPass1!", confirmPassword: "NewPass1!" })).toBeNull()
  })

  it("uses the same rules as sign-up", () => {
    for (const password of ["short1!", "nouppercase1!", "NOLOWER1!", "NoNumber!", "NoSpecial1", " Spaced1! "]) {
      const reset = resetPasswordSchema.safeParse({ password, confirmPassword: password })
      const signup = registerSchema.safeParse({ username: "ann", email: "ann@gmail.com", password, confirmPassword: password })
      expect(reset.success, password).toBe(false)
      expect(signup.success, password).toBe(false)
      expect(reset.success ? null : reset.error.errors[0]?.message).toBe(signup.success ? null : signup.error.errors[0]?.message)
    }
  })

  it("rejects a confirmation that doesn't match", () => {
    expect(firstError({ password: "NewPass1!", confirmPassword: "NewPass1?" })).toBe("auth.v.passwordsMismatch")
    expect(firstError({ password: "NewPass1!", confirmPassword: "" })).toBe("auth.v.confirmRequired")
  })
})

describe("static auth pages", () => {
  it("serves forgot and reset password as static per-language pages", () => {
    expect(STATIC_LOCALIZED_PATHS).toContain("/forgot-password")
    expect(STATIC_LOCALIZED_PATHS).toContain("/reset-password")
  })
})
