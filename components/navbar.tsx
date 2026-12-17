"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { LogOut, Menu, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { logout } from "@/lib/actions/auth";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";
import { LanguageMenu } from "@/components/language-switcher";
import { clearOfflineSets } from "@/lib/offline/store";

interface NavbarProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenMobileSidebar?: () => void;
  onCreateSubject?: () => void;
  currentPage?: NavPage;
  isLoggedIn?: boolean;
  /** Whether the subjects drawer (opened by the menu button on phones) is open. */
  subjectsOpen?: boolean;
}

export type NavPage = "home" | "mcqs" | "library" | "about";

const NAV_LINKS: { href: string; label: MessageKey; page: NavPage; signedInOnly?: boolean; signedOutOnly?: boolean }[] = [
  { href: "/home", label: "nav.home", page: "home", signedOutOnly: true },
  { href: "/mcqs", label: "nav.mcqs", page: "mcqs" },
  { href: "/library", label: "nav.library", page: "library", signedInOnly: true },
  { href: "/about", label: "nav.about", page: "about", signedOutOnly: true },
];

/** Submit button for the logout form: shows progress while the server signs out. */
function LogoutSubmit() {
  const { pending } = useFormStatus();
  const t = useT();
  return (
    <Button
      type="submit"
      variant="destructive"
      className="w-full sm:w-auto"
      pending={pending}
      pendingText={t("nav.loggingOut")}
    >
      {t("nav.logOut")}
    </Button>
  );
}

export default function Navbar({
  darkMode,
  onToggleDarkMode,
  onOpenMobileSidebar,
  currentPage = "home",
  isLoggedIn = false,
  subjectsOpen = false,
}: NavbarProps) {
  const t = useT();
  const links = NAV_LINKS.filter((link) => (isLoggedIn ? !link.signedOutOnly : !link.signedInOnly));
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const lastScrollY = useRef(0);

  // On phones, slide the top bar away while scrolling down and back when scrolling up
  // (transform only, so it never causes layout work).
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      if (window.innerWidth >= 768) {
        setIsHidden(false);
      } else if (y > lastScrollY.current && y > 50) {
        setIsHidden(true);
      } else if (y < lastScrollY.current) {
        setIsHidden(false);
      }
      lastScrollY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const themeLabel = darkMode ? t("nav.lightMode") : t("nav.darkMode");
  const ThemeIcon = darkMode ? Sun : Moon;

  return (
    <>
      <nav
        aria-label={t("nav.main")}
        className={cn(
          // "app-navbar": hidden in exam mode (see globals.css).
          "app-navbar fixed inset-x-0 top-0 z-50 border-b bg-background transition-transform duration-200 ease-out motion-reduce:transition-none md:bg-background/80 md:backdrop-blur-md",
          isHidden && "-translate-y-20 md:translate-y-0"
        )}
      >
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-3 px-4 md:px-6">
          {/* Left: brand */}
          <Link
            href={isLoggedIn ? "/mcqs" : "/home"}
            aria-label={t("nav.brandHome")}
            className="rounded-lg p-1 text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Logo />
          </Link>

          {/* Center: navigation (desktop) */}
          <div className="hidden items-center gap-1 rounded-full border bg-muted/60 p-1 md:flex">
            {links.map((link) => {
              const active = currentPage === link.page;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-full px-4 py-2 lg:px-5 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    active
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {t(link.label)}
                </Link>
              );
            })}
          </div>

          {/* Right: actions */}
          <div className="flex items-center gap-1 sm:gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleDarkMode}
              aria-label={themeLabel}
              title={themeLabel}
              className="size-11 rounded-full md:size-10"
            >
              <ThemeIcon className="size-5 md:size-4" aria-hidden="true" />
            </Button>

            <LanguageMenu />

            {isLoggedIn ? (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowLogoutModal(true)}
                aria-label={t("nav.logOut")}
                title={t("nav.logOut")}
                className="size-11 rounded-full text-red-600 hover:bg-red-500/10 hover:text-red-700 md:size-10 dark:text-red-400 dark:hover:text-red-300"
              >
                <LogOut className="size-5 md:size-4" aria-hidden="true" />
              </Button>
            ) : (
              <div className="flex items-center gap-1 sm:gap-2">
                <Button asChild variant="ghost" className="h-11 rounded-full px-3 md:h-9 md:px-4">
                  <Link href="/login">{t("nav.logIn")}</Link>
                </Button>
                {/* Very small phones: the landing page has its own big sign-up button. */}
                <Button asChild className="hidden h-11 rounded-full px-4 min-[400px]:inline-flex md:h-9">
                  <Link href="/register">{t("nav.getStarted")}</Link>
                </Button>
              </div>
            )}

            {isLoggedIn && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onOpenMobileSidebar}
                aria-label={t("nav.openSubjects")}
                aria-haspopup="dialog"
                aria-expanded={subjectsOpen}
                className="size-11 rounded-full md:hidden"
              >
                <Menu className="size-5" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>

        {/* Mobile navigation */}
        <div className="border-t bg-background md:hidden">
          <div className="mx-auto flex max-w-md items-center justify-center gap-1 px-2 py-2 min-[400px]:px-4">
            {links.map((link) => {
              const active = currentPage === link.page;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-11 min-w-0 flex-1 items-center justify-center rounded-full px-1 text-center text-[13px] leading-tight font-medium min-[400px]:text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    active ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span className="truncate">{t(link.label)}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Mobile-only spacer for the second navigation row */}
      <div className="app-navbar-spacer h-16 md:hidden"></div>

      <AlertDialog open={showLogoutModal} onOpenChange={setShowLogoutModal}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("nav.logOutTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("nav.logOutDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            {/* Saved offline copies belong to this account: remove them on log out. */}
            <form action={logout} onSubmit={() => void clearOfflineSets()}>
              <LogoutSubmit />
            </form>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
