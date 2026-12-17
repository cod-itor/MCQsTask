"use client"

import type React from "react"
import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  toLocale,
  type Locale,
} from "./config"
import { createTranslator, type TFunction } from "./translate"

type I18nContextValue = {
  locale: Locale
  t: TFunction
  setLocale: (locale: Locale) => void
}

const I18nContext = createContext<I18nContextValue | null>(null)

/** Reads the language cookie in the browser (null on the server). */
export function readLocaleCookie(): Locale | null {
  if (typeof document === "undefined") return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`))
  return match ? toLocale(decodeURIComponent(match[1])) : null
}

function writeLocaleCookie(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`
  document.documentElement.lang = locale
}

// Lets components outside a provider (404, error pages, the offline page) follow a switch.
const listeners = new Set<() => void>()
function subscribeCookie(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
function notifyCookie() {
  listeners.forEach((l) => l())
}

/**
 * Provides the language to client components. The server passes `locale` (from the
 * cookie, or from the [locale] segment on static pages), so the first paint is
 * already in the right language.
 */
export function I18nProvider({ locale: serverLocale, children }: { locale: Locale; children: React.ReactNode }) {
  const router = useRouter()
  const [locale, setLocaleState] = useState<Locale>(serverLocale)
  const [prevServerLocale, setPrevServerLocale] = useState<Locale>(serverLocale)

  // A server re-render (after a switch) brings the new locale down.
  if (serverLocale !== prevServerLocale) {
    setPrevServerLocale(serverLocale)
    setLocaleState(serverLocale)
  }

  const setLocale = useCallback(
    (next: Locale) => {
      writeLocaleCookie(next)
      setLocaleState(next)
      notifyCookie()
      // Re-render server components (titles, server-built text) in the new language.
      router.refresh()
    },
    [router]
  )

  const value = useMemo(() => ({ locale, t: createTranslator(locale), setLocale }), [locale, setLocale])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

/**
 * Outside a provider (root 404/error pages, the offline page): the cookie, read in
 * the browser after hydration. These pages render English on the server.
 */
function useCookieLocale(): Locale {
  return useSyncExternalStore(
    subscribeCookie,
    () => readLocaleCookie() ?? DEFAULT_LOCALE,
    () => DEFAULT_LOCALE
  )
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext)
  const cookieLocale = useCookieLocale()
  const fallback = useMemo<I18nContextValue>(
    () => ({
      locale: cookieLocale,
      t: createTranslator(cookieLocale),
      setLocale: (next: Locale) => {
        writeLocaleCookie(next)
        notifyCookie()
      },
    }),
    [cookieLocale]
  )
  return ctx ?? fallback
}

/** `const t = useT()` in client components. */
export function useT(): TFunction {
  return useI18n().t
}

export function useLocale(): Locale {
  return useI18n().locale
}
