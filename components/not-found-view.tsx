"use client"

import Link from "next/link"
import { AuthShell } from "@/components/auth/auth-shell"
import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n/client"

/**
 * The 404 screen. A client component so the root not-found page stays static:
 * the language comes from the provider, or from the cookie after hydration.
 */
export function NotFoundView() {
  const t = useT()
  return (
    <AuthShell title={t("notFound.title")} description={t("notFound.description")} homeLabel={t("nav.brandHome")}>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg" className="h-11 flex-1">
          <Link href="/home">{t("errors.goHome")}</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-11 flex-1">
          <Link href="/mcqs">{t("landing.openDashboard")}</Link>
        </Button>
      </div>
    </AuthShell>
  )
}
