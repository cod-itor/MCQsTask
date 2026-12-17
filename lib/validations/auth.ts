import * as z from 'zod'

// Messages are dictionary keys (messages/en/auth.ts); forms show them with t().

export const loginSchema = z.object({
  email: z.string()
    .trim()
    .toLowerCase()
    .min(1, "auth.v.emailRequired")
    .min(5, "auth.v.emailShort")
    .max(254, "auth.v.emailLong")
    .email("auth.v.emailInvalid")
    .endsWith("@gmail.com", "auth.v.emailGmail"),
  password: z.string()
    .min(1, "auth.v.passwordRequired")
    .max(128, "auth.v.passwordLong"),
})

export const registerSchema = z.object({
  username: z.string()
    .min(3, "auth.v.usernameShort")
    .max(30, "auth.v.usernameLong")
    .regex(/^[a-zA-Z0-9_ -]+$/, "auth.v.usernameChars"),
  email: z.string()
    .trim()
    .toLowerCase()
    .min(1, "auth.v.emailRequired")
    .min(5, "auth.v.emailShort")
    .max(254, "auth.v.emailLong")
    .email("auth.v.emailInvalid")
    .endsWith("@gmail.com", "auth.v.emailGmail"),
  password: z.string()
    .min(8, "auth.v.passwordMin")
    .max(128, "auth.v.passwordLong")
    .regex(/(?=.*[a-z])/, "auth.v.passwordLower")
    .regex(/(?=.*[A-Z])/, "auth.v.passwordUpper")
    .regex(/(?=.*\d)/, "auth.v.passwordNumber")
    .regex(/(?=.*[@$!%*?&])/, "auth.v.passwordSpecial")
    .refine((s) => !s.startsWith(' ') && !s.endsWith(' '), "auth.v.passwordSpaces"),
  confirmPassword: z.string().min(1, "auth.v.confirmRequired")
}).refine((data) => data.password === data.confirmPassword, {
  message: "auth.v.passwordsMismatch",
  path: ["confirmPassword"], // path of error
})

export type LoginFormValues = z.infer<typeof loginSchema>
export type RegisterFormValues = z.infer<typeof registerSchema>
