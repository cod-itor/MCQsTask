"use client";

import SubjectSidebar from "./subject-sidebar";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { LanguageToggle } from "@/components/language-switcher";
import { useT } from "@/lib/i18n/client";

interface MobileSidebarDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  darkMode: boolean;
  onCreateSubject?: () => void;
}

/**
 * Subjects list on phones. A Radix sheet from the right (like its trigger): focus moves into it, Escape and the
 * backdrop close it, and screen readers announce it as a dialog.
 */
export default function MobileSidebarDrawer({
  isOpen,
  onClose,
  darkMode,
  onCreateSubject,
}: MobileSidebarDrawerProps) {
  const t = useT();
  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      {/* From the right, the same side as its menu button in the navbar. */}
      <SheetContent
        side="right"
        className="w-[min(85vw,360px)] gap-0 border-l-0 p-0 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] shadow-2xl sm:max-w-none md:hidden [&_aside]:border-r-0"
      >
        <SheetTitle className="sr-only">{t("sidebar.title")}</SheetTitle>
        <SheetDescription className="sr-only">{t("sidebar.sheetDescription")}</SheetDescription>
        <div className="min-h-0 flex-1">
          <SubjectSidebar
            isOpen={isOpen}
            onClose={onClose}
            darkMode={darkMode}
            onCreateSubjectClick={onCreateSubject}
          />
        </div>
        <div className="shrink-0 border-t p-3">
          <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">{t("language.label")}</p>
          <LanguageToggle />
        </div>
      </SheetContent>
    </Sheet>
  );
}
