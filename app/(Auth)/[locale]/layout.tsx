import type React from "react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { I18nProvider } from "@/lib/i18n/client"
import { LOCALES, isLocale } from "@/lib/i18n/config"
import { createTranslator } from "@/lib/i18n/translate"

/**
 * Sign-in, sign-up and email confirmation stay static: each is prerendered once per
 * language, and the proxy rewrites /login to /km/login (internally, the URL doesn't
 * change) when the language cookie is km. Reading the cookie here instead would make
 * these pages dynamic again.
 */
export const dynamicParams = false

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = createTranslator(isLocale(locale) ? locale : "en")
  return {
    title: { absolute: t("meta.title"), template: "%s – fastiMQ" },
    description: t("meta.description"),
  }
}

export default async function LocaleAuthLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <I18nProvider locale={locale}>{children}</I18nProvider>
}
