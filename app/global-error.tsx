"use client"

import "./globals.css"
import { useI18n } from "@/lib/i18n/client"

// Last-resort screen when the root layout itself fails. It replaces the whole
// document, so it renders its own <html> and <body>. There is no provider here,
// so the language comes from the cookie (English on the server).
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t, locale } = useI18n()
  return (
    <html lang={locale}>
      <body className="flex min-h-screen items-center justify-center bg-background p-6 font-sans text-foreground antialiased">
        <main className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-xl">
          <p className="mb-2 text-lg font-bold">
            fasti<span className="text-primary">MQ</span>
          </p>
          <h1 className="mb-2 text-2xl font-semibold">{t("errors.title")}</h1>
          <p className="mb-6 text-sm text-muted-foreground">{t("errors.globalDescription")}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => reset()}
              className="h-11 flex-1 rounded-md bg-primary px-4 font-medium text-primary-foreground hover:bg-primary/90"
            >
              {t("common.retry")}
            </button>
            {/* A full page load: the app's router may be broken at this point. */}
            <a
              href="/home"
              className="flex h-11 flex-1 items-center justify-center rounded-md border px-4 font-medium hover:bg-accent"
            >
              {t("errors.goHome")}
            </a>
          </div>
          {error.digest ? (
            <p className="mt-6 text-xs text-muted-foreground">{t("errors.reference", { digest: error.digest })}</p>
          ) : null}
        </main>
      </body>
    </html>
  )
}
