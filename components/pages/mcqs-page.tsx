"use client";

import { useEffect, useMemo, useState } from "react";
import { setEditorReturn } from "@/lib/editor-return";
import { useRouter } from "next/navigation";
import { useSubjects } from "@/lib/subject-context";
import type React from "react";
import { toast } from "sonner";
import {
  BookOpen,
  Check,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  Headphones,
  ListChecks,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SelectSetModal } from "@/components/select-set-modal";
import { NewFileDialog } from "@/components/sets/set-dialogs";
import { editorUrlFor } from "@/components/sets/file-library";
import { ShortcutsButton, ShortcutsDialog } from "@/components/shortcuts-dialog";
import { recordRecentFile } from "@/lib/recent-files";
import { useShortcuts } from "@/lib/use-shortcuts";
import { ContinueCard, FirstFilePrompt, HomeHeader, RecentFiles, useDashboardFiles, useOpenFile } from "./dashboard-home";
import { getSetCount } from "@/lib/set-meta";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";

type Category = "mcq" | "reading" | "Audio Flashcard";
type Action = "practice" | "exam" | "edit";

interface ModeCard {
  key: string;
  category: Category;
  action: Action;
  title: MessageKey;
  description: MessageKey;
  points: MessageKey[];
  icon: React.ElementType;
  accent: string;
  button: string;
  /** Plural message for the count badge, called with { count }. */
  countLabel: MessageKey;
  /** Soft colour wash at the top of the card. */
  wash: string;
}

const MODE_CARDS: ModeCard[] = [
  {
    key: "practice",
    category: "mcq",
    action: "practice",
    title: "mcqsPage.practiceTitle",
    description: "mcqsPage.practiceDescription",
    points: ["mcqsPage.practicePoint1", "mcqsPage.practicePoint2", "mcqsPage.practicePoint3"],
    icon: ListChecks,
    accent: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    button: "bg-blue-600 hover:bg-blue-700 text-white",
    countLabel: "mcqsPage.countQuestions",
    wash: "from-blue-500/10 to-transparent to-60% dark:from-blue-500/15",
  },
  {
    key: "exam",
    category: "mcq",
    action: "exam",
    title: "mcqsPage.examTitle",
    description: "mcqsPage.examDescription",
    points: ["mcqsPage.examPoint1", "mcqsPage.examPoint2", "mcqsPage.examPoint3"],
    icon: Timer,
    accent: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    button: "bg-amber-600 hover:bg-amber-700 text-white",
    countLabel: "mcqsPage.countQuestions",
    wash: "from-amber-500/10 to-transparent to-60% dark:from-amber-500/15",
  },
  {
    key: "reading",
    category: "reading",
    action: "practice",
    title: "mcqsPage.readingTitle",
    description: "mcqsPage.readingDescription",
    points: ["mcqsPage.readingPoint1", "mcqsPage.readingPoint2", "mcqsPage.readingPoint3"],
    icon: BookOpen,
    accent: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    button: "bg-emerald-600 hover:bg-emerald-700 text-white",
    countLabel: "mcqsPage.countPassages",
    wash: "from-emerald-500/10 to-transparent to-60% dark:from-emerald-500/15",
  },
  {
    key: "listening",
    category: "Audio Flashcard",
    action: "practice",
    title: "mcqsPage.listeningTitle",
    description: "mcqsPage.listeningDescription",
    points: ["mcqsPage.listeningPoint1", "mcqsPage.listeningPoint2", "mcqsPage.listeningPoint3"],
    icon: Headphones,
    accent: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    button: "bg-violet-600 hover:bg-violet-700 text-white",
    countLabel: "mcqsPage.countWords",
    wash: "from-violet-500/10 to-transparent to-60% dark:from-violet-500/15",
  },
];


interface MCQsPageProps {
  onStartPractice: () => void;
  onStartExam: () => void;
  onInputMcqs: () => void;
  onStartReadingPractice: () => void;
  onInputReading: () => void;
  onStartListeningPractice: () => void;
  onInputListening: () => void;
  darkMode: boolean;
  onCreateSubject?: () => void;
  onOpenMobileSidebar?: () => void;
}

export default function MCQsPage({
  onStartPractice,
  onStartExam,
  onInputMcqs,
  onStartReadingPractice,
  onInputReading,
  onStartListeningPractice,
  onInputListening,
  darkMode,
  onCreateSubject,
  onOpenMobileSidebar,
}: MCQsPageProps) {
  const t = useT();
  const { subjects, activeSubjectId, mcqSets, readingSets, listeningSets, isSelectionReady } = useSubjects();
  const router = useRouter();
  const currentSubject = subjects.find((s) => s.id === activeSubjectId);
  // Counts only: sum the lengths instead of building flattened copies on every render.
  const { mcqCount, readingCount, listeningCount } = useMemo(() => {
    const id = activeSubjectId || "";
    const sum = (lengths: number[]) => lengths.reduce((total, n) => total + n, 0);
    return {
      mcqCount: sum((mcqSets[id] || []).map(getSetCount)),
      readingCount: sum((readingSets[id] || []).map(getSetCount)),
      listeningCount: sum((listeningSets[id] || []).map(getSetCount)),
    };
  }, [activeSubjectId, mcqSets, readingSets, listeningSets]);

  // Editors opened from here go back here.
  useEffect(() => setEditorReturn(null), []);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<"mcq" | "reading" | "Audio Flashcard">("mcq");
  const [modalAction, setModalAction] = useState<"practice" | "exam" | "edit">("practice");
  const [newFile, setNewFile] = useState<"create" | "import" | "ai" | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const files = useDashboardFiles();
  const openFile = useOpenFile();
  const [continueFile, ...recentFiles] = files;

  // Desktop shortcuts: N new file, I import, F My files, ? this list.
  useShortcuts(
    activeSubjectId
      ? {
          n: () => setNewFile("create"),
          i: () => setNewFile("import"),
          f: () => router.push("/library"),
          "?": () => setShowShortcuts(true),
        }
      : {}
  );

  // Routes each choice can lead to (empty files always open the editor).
  const routesFor = (category: "mcq" | "reading" | "Audio Flashcard", action: "practice" | "exam" | "edit") => {
    const editor = category === "mcq" ? "/mcqs/input" : category === "reading" ? "/mcqs/reading-input" : "/mcqs/listening-input";
    if (action === "edit") return [editor];
    if (action === "exam") return ["/mcqs/exam", editor];
    const practice = category === "mcq" ? "/mcqs/practice" : category === "reading" ? "/mcqs/reading-practice" : "/mcqs/listening-practice";
    return [practice, editor];
  };

  // These pages are client-only, so a full prefetch is safe and makes the click commit at once.
  const prefetchFor = (category: Category, action: Action) =>
    routesFor(category, action).forEach((route) => router.prefetch(route, { kind: "full" }));

  const openModal = (category: "mcq" | "reading" | "Audio Flashcard", action: "practice" | "exam" | "edit") => {
    setModalCategory(category);
    setModalAction(action);
    setModalOpen(true);
    // Start loading the next page while the user picks a file.
    prefetchFor(category, action);
  };

  const handleModalSelect = (isEmpty?: boolean, setId?: string) => {
    if (setId && activeSubjectId) {
      recordRecentFile({ subjectId: activeSubjectId, category: modalCategory, setId, action: isEmpty ? "edit" : modalAction });
    }
    if (isEmpty) {
      // Only explain the detour when the user wanted to practice, not when editing.
      if (modalAction !== "edit") {
        toast.info(t("mcqsPage.emptyFileToast"));
      }
      // Always route to the editor (input page) when empty
      if (modalCategory === "mcq") onInputMcqs();
      else if (modalCategory === "reading") onInputReading();
      else onInputListening();
      return;
    }

    if (modalAction === "practice") {
      if (modalCategory === "mcq") onStartPractice();
      else if (modalCategory === "reading") onStartReadingPractice();
      else onStartListeningPractice();
    } else if (modalAction === "exam") {
      onStartExam();
    } else if (modalAction === "edit") {
      if (modalCategory === "mcq") onInputMcqs();
      else if (modalCategory === "reading") onInputReading();
      else onInputListening();
    }
  };

  const countFor = (category: Category) =>
    category === "mcq" ? mcqCount : category === "reading" ? readingCount : listeningCount;

  return (
    <div className="min-h-screen pt-24 md:pt-20">
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:py-10">
        {subjects.length === 0 ? (
          <EmptyPanel
            icon={FolderPlus}
            title={t("mcqsPage.createFirstTitle")}
            description={t("mcqsPage.createFirstDescription")}
            action={
              <Button size="lg" className="h-11 rounded-full px-6" onClick={onCreateSubject || onOpenMobileSidebar}>
                <FolderPlus aria-hidden="true" />
                {t("mcqsPage.createSubject")}
              </Button>
            }
          />
        ) : !activeSubjectId && !isSelectionReady ? (
          // The saved subject is restored after hydration: no "Choose a subject" flash.
          <div role="status" aria-busy="true">
            <span className="sr-only">{t("common.loading")}</span>
            <div aria-hidden="true">
              <Skeleton className="h-10 w-2/3 max-w-sm" />
              <Skeleton className="mt-3 h-5 w-1/2 max-w-xs" />
              <Skeleton className="mt-6 h-32 w-full rounded-3xl" />
              <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-48 rounded-3xl" />
                ))}
              </div>
            </div>
          </div>
        ) : !activeSubjectId ? (
          <EmptyPanel
            icon={FolderOpen}
            title={t("mcqsPage.chooseTitle")}
            description={t("mcqsPage.chooseDescription")}
            action={
              onOpenMobileSidebar ? (
                <Button size="lg" className="h-11 rounded-full px-6 md:hidden" onClick={onOpenMobileSidebar}>
                  <FolderOpen aria-hidden="true" />
                  {t("mcqsPage.chooseSubject")}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <HomeHeader
              subjectName={currentSubject?.name ?? ""}
              counts={{ mcq: mcqCount, reading: readingCount, listening: listeningCount }}
              onSwitchSubject={onOpenMobileSidebar}
              onNewFile={() => setNewFile("create")}
              onImport={() => setNewFile("import")}
              onCreateWithAi={() => setNewFile("ai")}
              shortcutsButton={<ShortcutsButton onClick={() => setShowShortcuts(true)} />}
            />

            {continueFile ? (
              <ContinueCard
                file={continueFile}
                onOpen={(action) => openFile(continueFile.category, continueFile.set.id, action)}
              />
            ) : (
              <FirstFilePrompt
                subjectName={currentSubject?.name ?? ""}
                onNewFile={() => setNewFile("create")}
                onImport={() => setNewFile("import")}
                onCreateWithAi={() => setNewFile("ai")}
              />
            )}

            {/* Practice modes */}
            <h2 className="mb-4 text-lg font-semibold">{t("home.practiceHeading")}</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {MODE_CARDS.map((card, i) => {
                const count = countFor(card.category);
                const isEmpty = count === 0;
                return (
                  <article
                    key={card.key}
                    className={cn(
                      "group relative flex animate-in flex-col overflow-hidden rounded-3xl border bg-card bg-gradient-to-b p-5 fade-in slide-in-from-bottom-2 duration-300 fill-mode-both transition-[transform,box-shadow] hover:-translate-y-1 hover:shadow-lg has-[button:active]:scale-[0.99] motion-reduce:animate-none motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                      card.wash
                    )}
                    style={{ animationDelay: `${i * 60}ms` }}
                  >
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <span className={cn("flex size-12 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 motion-reduce:transition-none", card.accent)}>
                        <card.icon className="size-6" aria-hidden="true" />
                      </span>
                      <span className="rounded-full bg-background/80 px-2.5 py-1 text-xs font-medium text-muted-foreground tabular-nums shadow-xs">
                        {t(card.countLabel, { count })}
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold">{t(card.title)}</h3>
                    <p className="mt-1 mb-4 text-sm text-pretty text-muted-foreground sm:mb-0">{t(card.description)}</p>
                    <ul className="mt-4 mb-5 hidden flex-1 space-y-2 text-sm sm:block">
                      {card.points.map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          <span>{t(point)}</span>
                        </li>
                      ))}
                    </ul>
                    {/* The button covers the whole card (after:inset-0), so the card is one large tap target. */}
                    <Button
                      onClick={() => openModal(card.category, isEmpty ? "edit" : card.action)}
                      variant={isEmpty ? "outline" : "default"}
                      className={cn(
                        "h-11 w-full rounded-xl after:absolute after:inset-0 after:rounded-2xl",
                        !isEmpty && card.button
                      )}
                    >
                      {isEmpty ? (
                        <>
                          <FilePlus2 aria-hidden="true" />
                          {t(
                            card.category === "reading"
                              ? "mcqsPage.addPassages"
                              : card.category === "mcq"
                              ? "mcqsPage.addQuestions"
                              : "mcqsPage.addWords"
                          )}
                        </>
                      ) : card.action === "exam" ? (
                        t("mcqsPage.startExam")
                      ) : (
                        t("mcqsPage.startPracticing")
                      )}
                    </Button>
                  </article>
                );
              })}
            </div>

            <RecentFiles
              files={recentFiles.slice(0, 4)}
              onOpen={(file) => openFile(file.category, file.set.id, file.action)}
            />

            <NewFileDialog
              open={newFile !== null}
              onOpenChange={(isOpen) => !isOpen && setNewFile(null)}
              category="mcq"
              purpose={newFile ?? "create"}
              onCreated={(category, setId) => {
                recordRecentFile({ subjectId: activeSubjectId, category, setId, action: "edit" });
                router.push(editorUrlFor(category, newFile ?? "create"));
              }}
            />
            <ShortcutsDialog
              open={showShortcuts}
              onOpenChange={setShowShortcuts}
              shortcuts={[
                { keys: "N", label: t("home.shortcutNew") },
                { keys: "I", label: t("home.shortcutImport") },
                { keys: "F", label: t("home.shortcutFiles") },
                { keys: "?", label: t("home.shortcutHelp") },
              ]}
            />

            <SelectSetModal
              open={modalOpen}
              onOpenChange={setModalOpen}
              category={modalCategory}
              onSelect={handleModalSelect}
              darkMode={darkMode}
            />
          </>
        )}
      </div>
    </div>
  );
}

function EmptyPanel({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mx-auto mt-6 max-w-md animate-in rounded-2xl border border-dashed bg-card p-8 text-center fade-in slide-in-from-bottom-2 duration-300 md:p-10 motion-reduce:animate-none">
      <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Icon className="size-7" aria-hidden="true" />
      </span>
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 mb-6 text-sm text-pretty text-muted-foreground">{description}</p>
      {action}
    </div>
  );
}
