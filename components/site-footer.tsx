import Link from "next/link"
import { Logo } from "@/components/brand/logo"
import { getT } from "@/lib/i18n/server"
import type { MessageKey } from "@/lib/i18n/translate"

const LINKS: { href: string; label: MessageKey }[] = [
  { href: "/home", label: "nav.home" },
  { href: "/mcqs", label: "footer.dashboard" },
  { href: "/about", label: "nav.about" },
]

export async function SiteFooter({ isLoggedIn }: { isLoggedIn?: boolean }) {
  const t = await getT()
  return (
    <footer className="border-t bg-background">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-2">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">
            {t("footer.tagline")}
          </p>
        </div>
        <nav aria-label={t("footer.navLabel")} className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded py-2 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {t(link.label)}
            </Link>
          ))}
          {!isLoggedIn ? (
            <Link
              href="/login"
              className="rounded py-2 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {t("nav.logIn")}
            </Link>
          ) : null}
        </nav>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-muted-foreground sm:px-6">
          {t("footer.copyright", { year: new Date().getFullYear() })}
        </p>
      </div>
    </footer>
  )
}
