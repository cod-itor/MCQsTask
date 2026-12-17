"use client";

import { useState, useEffect } from "react";
import { useSubjects } from "@/lib/subject-context";
import { Button } from "@/components/ui/button";
import SubjectItem from "./subject-item";
import CreateSubjectModal from "./create-subject-modal";
import { FolderPlus, Plus, Star } from "lucide-react";
import { useRouter, usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";


interface SubjectSidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  darkMode: boolean;
  onCreateSubjectClick?: () => void;
}

export default function SubjectSidebar({
  isOpen = true,
  onClose,
  darkMode,
  onCreateSubjectClick,
}: SubjectSidebarProps) {
  const t = useT();
  const { subjects, activeSubjectId, setActiveSubject } = useSubjects();
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Separate favorites and non-favorites
  const favorites = subjects
    .filter((s) => s.isFavorite)
    .sort((a, b) => a.name.localeCompare(b.name));
  const others = subjects
    .filter((s) => !s.isFavorite)
    .sort((a, b) => a.name.localeCompare(b.name));

  const router = useRouter();
  const pathname = usePathname();

  const handleSubjectClick = (subjectId: string) => {
    setActiveSubject(subjectId);
    // The files page shows the chosen subject's files; anywhere else, open its dashboard.
    if (!pathname.startsWith('/mcqs') && !pathname.startsWith('/library')) {
      router.push('/mcqs');
    }
    if (onClose) {
      onClose();
    }
  };

  const handleCreateClick = () => {
    if (onCreateSubjectClick) {
      onCreateSubjectClick();
      return;
    }
    setShowCreateModal(true);
  };

  const handleCloseModal = () => {
    setShowCreateModal(false);
  };

  // ALWAYS expose the create function globally
  useEffect(() => {
    // Make the function accessible globally so any component can trigger it
    (window as any).openCreateSubjectModal = () => {
      if (onCreateSubjectClick) {
        onCreateSubjectClick();
        return;
      }
      setShowCreateModal(true);
    };

    return () => {
      // Cleanup when component unmounts
      if ((window as any).openCreateSubjectModal) {
        delete (window as any).openCreateSubjectModal;
      }
    };
  }, [onCreateSubjectClick]);

  const renderList = (list: typeof subjects) => (
    <ul className="space-y-1">
      {list.map((subject) => (
        <li key={subject.id}>
          <SubjectItem
            subject={subject}
            isActive={activeSubjectId === subject.id}
            onClick={() => handleSubjectClick(subject.id)}
            darkMode={darkMode}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <aside aria-label={t("sidebar.title")} className="flex h-full flex-col overflow-hidden border-r bg-sidebar text-sidebar-foreground">
        {/* Header */}
        <div className="border-b p-4">
          {/* In the mobile drawer, leave room for its close button. */}
          <div className={`mb-3 flex items-center justify-between ${onClose ? "pr-10" : ""}`}>
            <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">{t("subjects.mySubjects")}</h2>
            {subjects.length > 0 ? (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {subjects.length}
              </span>
            ) : null}
          </div>
          <Button onClick={handleCreateClick} className="h-11 w-full rounded-xl">
            <Plus aria-hidden="true" />
            {t("subjects.newSubject")}
          </Button>
        </div>

        {/* Subjects list */}
        <div className="flex-1 overflow-y-auto">
          {subjects.length === 0 ? (
            <div className="p-6 text-center">
              <FolderPlus className="mx-auto mb-3 size-8 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm text-pretty text-muted-foreground">
                {t("subjects.empty")}
              </p>
            </div>
          ) : (
            <div className="animate-in space-y-5 p-3 fade-in duration-300 motion-reduce:animate-none">
              {favorites.length > 0 && (
                <section aria-label={t("subjects.favoritesLabel")}>
                  <p className="mb-2 flex items-center gap-1.5 px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <Star className="size-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                    {t("subjects.favorites")}
                  </p>
                  {renderList(favorites)}
                </section>
              )}

              {others.length > 0 && (
                <section aria-label={favorites.length > 0 ? t("subjects.all") : t("sidebar.title")}>
                  {favorites.length > 0 && (
                    <p className="mb-2 px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {t("subjects.all")}
                    </p>
                  )}
                  {renderList(others)}
                </section>
              )}
            </div>
          )}
        </div>
      </aside>

      {showCreateModal && (
        <CreateSubjectModal onClose={handleCloseModal} darkMode={darkMode} />
      )}
    </>
  );
}
