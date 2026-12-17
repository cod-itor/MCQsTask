/** Interface languages. URLs never change with the language: it lives in a cookie. */
export const LOCALES = ["en", "km"] as const
export type Locale = (typeof LOCALES)[number]

export const DEFAULT_LOCALE: Locale = "en"

/** Cookie that stores the chosen language (read by the server, so there is no flash). */
export const LOCALE_COOKIE = "NEXT_LOCALE"

/** One year, in seconds. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value)
}

export function toLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE
}

/** Names shown in the language switcher, each in its own language. */
export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  km: "ខ្មែរ",
}

/** BCP 47 tags for Intl formatting. */
export const LOCALE_INTL: Record<Locale, string> = {
  en: "en-US",
  km: "km-KH",
}

/**
 * Pages served as two prerendered variants (one per language). The proxy rewrites
 * /login to /km/login (internally) when the cookie says km, so they stay static.
 */
export const STATIC_LOCALIZED_PATHS = [
  "/login",
  "/register",
  "/verify-email",
  "/forgot-password",
  "/reset-password",
] as const
