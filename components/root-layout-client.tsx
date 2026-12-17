"use client";

import type React from "react";

import { useState, useEffect, useRef } from "react";
import Navbar from "@/components/navbar";
import SubjectSidebar from "@/components/subject-sidebar";
import MobileSidebarDrawer from "@/components/mobile-sidebar-drawer";
import CreateSubjectModal from "@/components/create-subject-modal";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { useDarkMode } from "@/lib/dark-mode-context";
import { ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { truncateName } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import { clearOfflineSets, ensureOfflineOwner } from "@/lib/offline/store";
import type { NavPage } from "@/components/navbar";
import { UserNameProvider } from "@/lib/user-context";

interface RootLayoutClientProps {
  children: React.ReactNode;
  isLoggedIn: boolean;
  username?: string;
  /** Signed-in user's id: offline copies of sets are kept per account. */
  userId?: string | null;
}

export default function RootLayoutClient({ children, isLoggedIn, username, userId }: RootLayoutClientProps) {
  const t = useT();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { darkMode, toggleDarkMode } = useDarkMode();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);

  const hasToastedRef = useRef(false);

  // Offline copies belong to the signed-in account only.
  useEffect(() => {
    // Signed out (e.g. a shared device after the session ended): remove any saved copies.
    if (userId) void ensureOfflineOwner(userId);
    else void clearOfflineSets();
  }, [userId]);
  
  useEffect(() => {
    if (!isLoggedIn || !username || hasToastedRef.current) return;
    const message =
      searchParams.get('verified') === '1'
        ? t("toast.welcomeVerified", { name: truncateName(username) }) // from the confirmation link or code
        : searchParams.get('logged_in') === 'true'
          ? t("toast.welcomeBack", { name: truncateName(username) })
          : null;
    if (!message) return;
    hasToastedRef.current = true;
    // On a full page load this effect can run before the toaster is listening:
    // queue the toast on the next tick, then clean up the URL.
    const timer = window.setTimeout(() => {
      toast.success(message);
      router.replace(pathname);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isLoggedIn, username, searchParams, pathname, router, t]);


  const handleCreateSubject = () => {
    if (window.innerWidth < 768) {
      setMobileDrawerOpen(false);
    }
    setShowCreateModal(true);
  };

  if (typeof window !== "undefined") {
    (window as any).openMobileSidebar = () => setMobileDrawerOpen(true);
    (window as any).closeDesktopSidebar = () => setDesktopSidebarOpen(false);
  }

  // The subjects sidebar: on the dashboard and the files page, signed in only.
  const showSidebar = (pathname.startsWith("/mcqs") || pathname.startsWith("/library")) && isLoggedIn;
  
  const gapFixPage =
    pathname === "/" ||
    pathname === "/home" ||
    pathname === "/about" ||
    pathname.startsWith("/mcqs") ||
    pathname.startsWith("/library");

  const getCurrentPage = (): NavPage => {
    if (pathname.startsWith("/mcqs")) return "mcqs";
    if (pathname.startsWith("/library")) return "library";
    if (pathname === "/about") return "about";
    return "home";
  };

  const isAuthPage = pathname.startsWith("/login") || pathname.startsWith("/register");

  return (
    <>
      {!isAuthPage && (
        <Navbar
          darkMode={darkMode}
          onToggleDarkMode={toggleDarkMode}
          onOpenMobileSidebar={() => setMobileDrawerOpen(prev => !prev)}
          onCreateSubject={handleCreateSubject}
          currentPage={getCurrentPage()}
          isLoggedIn={isLoggedIn}
          subjectsOpen={mobileDrawerOpen}
        />
      )}

      <main className="min-h-screen">
        {/* Theme comes from the "dark" class on <html> (set before paint), so the
            first paint already has the right colours. */}
        <div className="min-h-screen bg-background text-foreground transition-colors duration-300">
          <div
            className={`flex min-h-[calc(100vh-80px)] supports-[height:100dvh]:min-h-[calc(100dvh-80px)] ${
              gapFixPage ? "" : "pt-20"
            } relative`}
          >
            {/* Dummy spacer to push content */}
            {showSidebar && (
              <div 
                className={`hidden md:block transition-[width] duration-300 ease-in-out shrink-0 ${
                  !desktopSidebarOpen ? "w-0" : "w-64"
                }`} 
              />
            )}

            {/* Actual sliding Desktop Sidebar */}
            {showSidebar && (
              <div
                className={`hidden md:block fixed z-40 top-20 bottom-0 transition-transform duration-300 ease-in-out ${
                  !desktopSidebarOpen ? "-translate-x-full" : "translate-x-0"
                } w-64`}
              >
                <div className="w-64 h-full shadow-sm relative group border-r">
                  <SubjectSidebar
                    darkMode={darkMode}
                    onCreateSubjectClick={handleCreateSubject}
                  />
                  
                  {/* Floating Toggle Button */}
                  <button
                    onClick={() => setDesktopSidebarOpen(!desktopSidebarOpen)}
                    className={`absolute top-10 -right-4 z-50 flex items-center justify-center size-8 rounded-lg border bg-card text-muted-foreground shadow-sm transition-transform duration-300 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none ${!desktopSidebarOpen ? "translate-x-4" : ""}`}
                    aria-label={desktopSidebarOpen ? t("nav.hideSubjects") : t("nav.showSubjects")}
                    aria-expanded={desktopSidebarOpen}
                  >
                    <ChevronLeft className={`w-4 h-4 transition-transform duration-300 ${!desktopSidebarOpen ? "rotate-180" : ""}`} />
                  </button>
                </div>
              </div>
            )}

            {/* Mobile Drawer */}
            <MobileSidebarDrawer
              isOpen={mobileDrawerOpen}
              onClose={() => setMobileDrawerOpen(false)}
              darkMode={darkMode}
              onCreateSubject={handleCreateSubject}
            />

            {/* Main Content */}
            <div className="flex-1 min-w-0 overflow-x-hidden">
              <UserNameProvider value={isLoggedIn ? (username ?? null) : null}>{children}</UserNameProvider>
            </div>
          </div>
        </div>
      </main>

      {showCreateModal && (
        <CreateSubjectModal
          onClose={() => setShowCreateModal(false)}
          darkMode={darkMode}
        />
      )}
    </>
  );
}
