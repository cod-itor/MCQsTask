"use client";

import { ReviewDueBanner } from "@/components/review/review-due-banner";
import { useMemo, useState } from "react";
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
  PencilLine,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectSetModal } from "@/components/select-set-modal";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import { getSetCount } from "@/lib/set-meta";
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
  },
];

const MANAGE: { category: Category; label: MessageKey; icon: React.ElementType }[] = [
  { category: "mcq", label: "mcqsPage.manageMcqs", icon: ListChecks },
  { category: "reading", label: "mcqsPage.manageReading", icon: BookOpen },
  { category: "Audio Flashcard", label: "mcqsPage.manageListening", icon: Headphones },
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
  const { subjects, activeSubjectId, mcqSets, readingSets, listeningSets } = useSubjects();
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

  const [modalOpen, setModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<"mcq" | "reading" | "Audio Flashcard">("mcq");
  const [modalAction, setModalAction] = useState<"practice" | "exam" | "edit">("practice");

  // Routes each choice can lead to (empty files always open the editor).
  const routesFor = (category: "mcq" | "reading" | "Audio Flashcard", action: "practice" | "exam" | "edit") => {
    const editor = category === "mcq" ? "/mcqs/input" : category === "reading" ? "/mcqs/reading-input" : "/mcqs/listening-input";
    if (action === "edit") return [editor];
    if (action === "exam") return ["/mcqs/exam", editor];
    const practice = category === "mcq" ? "/mcqs/practice" : category === "reading" ? "/mcqs/reading-practice" : "/mcqs/listening-practice";
    return [practice, editor];
  };

  const openModal = (category: "mcq" | "reading" | "Audio Flashcard", action: "practice" | "exam" | "edit") => {
    setModalCategory(category);
    setModalAction(action);
    setModalOpen(true);
    // Start loading the next page while the user picks a file (the whole page: these
    // pages have no server data, so it's safe to keep).
    routesFor(category, action).forEach((route) => router.prefetch(route, { kind: "full" }));
  };

  const handleModalSelect = (isEmpty?: boolean) => {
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
        {subjects.length > 0 && <ReviewDueBanner />}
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
            {/* Subject header */}
            <div className="mb-8 flex animate-in flex-col gap-4 fade-in duration-300 sm:flex-row sm:items-end sm:justify-between motion-reduce:animate-none">
              <div className="min-w-0">
                <p className="text-sm font-medium text-muted-foreground">{t("mcqsPage.subjectLabel")}</p>
                <h1 className="mt-1 text-[clamp(1.75rem,2vw+1rem,2.5rem)] leading-tight font-bold tracking-tight break-words">
                  {currentSubject?.name}
                </h1>
                <ul className="mt-3 flex flex-wrap gap-2 text-sm" aria-label={t("mcqsPage.contentsLabel")}>
                  <li className="rounded-full bg-blue-500/10 px-3 py-1 font-medium text-blue-700 dark:text-blue-300">
                    {t("mcqsPage.countMcqs", { count: mcqCount })}
                  </li>
                  <li className="rounded-full bg-emerald-500/10 px-3 py-1 font-medium text-emerald-700 dark:text-emerald-300">
                    {t("mcqsPage.countPassages", { count: readingCount })}
                  </li>
                  <li className="rounded-full bg-violet-500/10 px-3 py-1 font-medium text-violet-700 dark:text-violet-300">
                    {t("mcqsPage.countWords", { count: listeningCount })}
                  </li>
                </ul>
              </div>
              {onOpenMobileSidebar ? (
                <Button variant="outline" className="h-11 self-start rounded-full md:hidden" onClick={onOpenMobileSidebar}>
                  <FolderOpen aria-hidden="true" />
                  {t("mcqsPage.switchSubject")}
                </Button>
              ) : null}
            </div>

            {/* Practice modes */}
            <h2 className="mb-4 text-lg font-semibold">{t("mcqsPage.practiceHeading")}</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {MODE_CARDS.map((card, i) => {
                const count = countFor(card.category);
                const isEmpty = count === 0;
                return (
                  <article
                    key={card.key}
                    className="group relative flex animate-in flex-col rounded-2xl border bg-card p-5 fade-in slide-in-from-bottom-2 duration-300 fill-mode-both transition-transform hover:-translate-y-0.5 motion-reduce:animate-none motion-reduce:transition-none"
                    style={{ animationDelay: `${i * 60}ms` }}
                  >
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <span className={cn("flex size-11 items-center justify-center rounded-xl", card.accent)}>
                        <card.icon className="size-5" aria-hidden="true" />
                      </span>
                      <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">
                        {t(card.countLabel, { count })}
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold">{t(card.title)}</h3>
                    <p className="mt-1 text-sm text-pretty text-muted-foreground">{t(card.description)}</p>
                    <ul className="mt-4 mb-5 flex-1 space-y-2 text-sm">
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

            {/* Manage content */}
            <h2 className="mt-10 mb-4 text-lg font-semibold">{t("mcqsPage.manageHeading")}</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {MANAGE.map((entry) => {
                const count = countFor(entry.category);
                return (
                  <button
                    key={entry.label}
                    type="button"
                    onClick={() => openModal(entry.category, "edit")}
                    className="flex min-h-14 items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <entry.icon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{t(entry.label)}</span>
                      <span className="block text-xs text-muted-foreground">
                        {count === 0 ? t("mcqsPage.manageEmpty") : t("mcqsPage.manageHint")}
                      </span>
                    </span>
                    <PencilLine className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                );
              })}
            </div>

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
