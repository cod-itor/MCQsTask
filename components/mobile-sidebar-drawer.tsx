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
 * Subjects list on phones. A Radix sheet: focus moves into it, Escape and the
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
      <SheetContent side="left" className="w-[min(20rem,85vw)] gap-0 p-0 md:hidden">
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
