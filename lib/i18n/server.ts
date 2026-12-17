import { cache } from "react"
import { cookies } from "next/headers"
import { LOCALE_COOKIE, toLocale, type Locale } from "./config"
import { createTranslator, type TFunction } from "./translate"

/**
 * The visitor's language, from the cookie. Server components, server actions and
 * generateMetadata only. Reading the cookie makes a route dynamic, so static pages
 * (login, register, verify-email) get the locale from their [locale] param instead.
 */
export const getLocale = cache(async (): Promise<Locale> => {
  const store = await cookies()
  return toLocale(store.get(LOCALE_COOKIE)?.value)
})

/** `const t = await getT()` in server components, server actions and metadata. */
export async function getT(locale?: Locale): Promise<TFunction> {
  return createTranslator(locale ?? (await getLocale()))
}
