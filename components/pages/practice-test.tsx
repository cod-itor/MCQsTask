"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useSubjects } from "@/lib/subject-context";
import { Button } from "@/components/ui/button";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { QuestionEditor } from "@/components/MCQEditorPage/question-editor";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { MCQ } from "@/lib/types";
import { mixOptionOrder, shuffleArray } from "@/lib/shuffle";
import {
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Hash,
  History,
  X,
  Lightbulb,
  LogOut,
  Pencil,
  RotateCcw,
  Shuffle,
  ArrowDownUp,
  Trophy,
  Undo2,
  BookOpen,
} from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { OfflineError } from "@/lib/offline/require-online";
import { hasUniqueIds } from "@/lib/question-keys";
import { getAnswerIndexForKey } from "@/lib/exam-keys";
import { SafeHtml } from "@/components/safe-html";
import {
  ExpandCard,
  KeyHint,
  OptionCard,
  QuestionText,
  ResultBanner,
  SideCard,
  StatRow,
  StudyBody,
  StudyBottomBar,
  StudyScreen,
  StudyTips,
  StudyTopBar,
  hasStudyTips,
  isTypingTarget,
  useSwipe,
  type OptionState,
} from "@/components/study/study-ui";

interface PracticeTestProps {
  onBack: () => void;
  darkMode: boolean;
  onOpenMobileSidebar?: () => void;
  /** Practice only, no editing (the offline page works on a local copy). */
  readOnly?: boolean;
}

interface ShuffledQuestion {
  id: string;
  /** Position in the saved set. Older sets can have missing or repeated ids, so
   *  this (not the id) is what links a shown question back to its source. */
  srcIndex: number;
  q: string;
  opts: string[];
  answer: number;
  explanation?: string;
  easy?: string;
  keywords?: string;
  memory?: string;
  originalOpts: string[];
  originalAnswer: number;
}

const EMPTY_MCQS: MCQ[] = [];

/** Where the learner stopped in a set (ordered practice only), per set. */
const positionKey = (setId: string) => `ditor:practice-position:${setId}`;
const readPosition = (setId: string | null): number => {
  if (!setId) return 0;
  try {
    const n = Number(localStorage.getItem(positionKey(setId)));
    return Number.isInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
};

/** Builds the question shown in practice, optionally with its options mixed. */
const toDisplayQuestion = (q: MCQ, mixOptions: boolean, srcIndex: number): ShuffledQuestion => {
  const tips = { easy: q.easy, keywords: q.keywords, memory: q.memory };
  if (mixOptions) {
    // Create array of [option, originalIndex] pairs
    // "All of the above"-type options keep their place.
    const shuffledOptions = mixOptionOrder(q.opts).map((idx) => ({ opt: q.opts[idx], idx }));
    return {
      id: q.id,
      srcIndex,
      q: q.q,
      opts: shuffledOptions.map((item) => item.opt),
      // Find new position of correct answer
      answer: shuffledOptions.findIndex((item) => item.idx === q.answer),
      explanation: q.explanation,
      ...tips,
      originalOpts: q.opts,
      originalAnswer: q.answer,
    };
  }
  return {
    id: q.id,
    srcIndex,
    q: q.q,
    opts: q.opts,
    answer: q.answer,
    explanation: q.explanation,
    ...tips,
    originalOpts: q.opts,
    originalAnswer: q.answer,
  };
};

/**
 * Where a shown question's source is in `mcqs` now: by id when every id is unique
 * (survives reordering by a server refresh), otherwise by its saved position.
 */
const sourceIndexOf = (shown: ShuffledQuestion, mcqs: MCQ[]): number => {
  if (hasUniqueIds(mcqs)) return mcqs.findIndex((m) => m.id === shown.id);
  return shown.srcIndex < mcqs.length ? shown.srcIndex : -1;
};

/** True when the shown question still matches the saved one. */
const hasSameContent = (src: MCQ, shown: ShuffledQuestion) =>
  src.q === shown.q &&
  src.answer === shown.originalAnswer &&
  (src.explanation || "") === (shown.explanation || "") &&
  (src.easy || "") === (shown.easy || "") &&
  (src.keywords || "") === (shown.keywords || "") &&
  (src.memory || "") === (shown.memory || "") &&
  JSON.stringify(src.opts) === JSON.stringify(shown.originalOpts);

export default function PracticeTest({
  onBack,
  darkMode,
  onOpenMobileSidebar,
  readOnly = false,
}: PracticeTestProps) {
  const t = useT();
  const { activeSubjectId, activeMcqSetId, getMcqSet, subjects, updateMcqSet, isSelectionReady } =
    useSubjects();
  const currentSubject = subjects.find((s) => s.id === activeSubjectId);
  const currentSet = getMcqSet(activeSubjectId, activeMcqSetId);
  const mcqs = currentSet ? currentSet.mcqs : EMPTY_MCQS;
  const setId = currentSet?.id ?? null;

  const [displayQuestions, setDisplayQuestions] = useState<ShuffledQuestion[]>(
    () => mcqs.map((q, i) => toDisplayQuestion(q, false, i))
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  // `answers` holds the option picked for each question (it can change until checked).
  // `checked` records the answer at the moment "Show answer" is pressed: it is locked,
  // and it is what the counters, the colours and "Retry incorrect" use.
  const [checked, setChecked] = useState<Record<number, number>>({});
  const [shuffle, setShuffle] = useState(false);
  const [mixOptions, setMixOptions] = useState(false);
  const [retryMode, setRetryMode] = useState(false);

  const [editingQuestionIndex, setEditingQuestionIndex] = useState<
    number | null
  >(null);
  // "Jump to question" dialog (large sets) and its typed number.
  const [jumpOpen, setJumpOpen] = useState(false);
  // Correct answers in a row in this session (encouragement only).
  const [streak, setStreak] = useState(0);
  const [streakIndex, setStreakIndex] = useState(-1);
  // "Continue where you left off": the saved position offered once per visit.
  const [resumeIndex, setResumeIndex] = useState(0);
  const [jumpValue, setJumpValue] = useState("");
  // Bumped to rebuild the question list on demand (e.g. when leaving retry mode).
  const [rebuildCount, setRebuildCount] = useState(0);

  const mcqsRef = useRef(mcqs);
  mcqsRef.current = mcqs;
  const bodyRef = useRef<HTMLDivElement>(null);

  // Build the question list (and reset progress) on first load, when the file
  // changes, when Shuffle/Mix is toggled, or when leaving retry mode.
  useEffect(() => {
    let questions = mcqsRef.current.map((q, srcIndex) => ({ q, srcIndex }));

    // Shuffle questions if enabled
    if (shuffle) {
      questions = shuffleArray(questions);
    }

    setDisplayQuestions(questions.map(({ q, srcIndex }) => toDisplayQuestion(q, mixOptions, srcIndex)));
    setCurrentIndex(0);
    setAnswers({});
    setChecked({});
    setStreak(0);
    // Offer the saved position only for the set's own order.
    setResumeIndex(shuffle ? 0 : readPosition(setId));
  }, [shuffle, mixOptions, setId, rebuildCount]);

  // Remember the position in ordered practice (not while shuffled or retrying).
  useEffect(() => {
    if (!setId || shuffle || retryMode) return;
    try {
      // Position 0 is never written, so opening a set doesn't forget the saved place.
      if (currentIndex > 0) localStorage.setItem(positionKey(setId), String(currentIndex));
    } catch {
      // Storage blocked: nothing to remember.
    }
  }, [currentIndex, setId, shuffle, retryMode]);

  // When only the text of questions changes (e.g. after editing one here, or when
  // fresh data arrives from the server), update them in place and keep progress.
  useEffect(() => {
    setDisplayQuestions((prev) => {
      let changed = false;
      const next = prev.map((shown) => {
        const srcIndex = sourceIndexOf(shown, mcqs);
        const src = srcIndex === -1 ? undefined : mcqs[srcIndex];
        if (!src || (srcIndex === shown.srcIndex && hasSameContent(src, shown))) return shown;
        changed = true;
        return toDisplayQuestion(src, mixOptions, srcIndex);
      });
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mcqs]);

  // A new question starts at the top of the screen.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [currentIndex, editingQuestionIndex]);

  const handleToggleShuffle = () => {
    setShuffle(!shuffle);
  };

  const handleToggleMix = () => {
    setMixOptions(!mixOptions);
  };

  const handleRetryIncorrect = () => {
    const incorrectQuestions = displayQuestions.filter((q, idx) => {
      const result = checked[idx];
      return result !== undefined && result !== q.answer;
    });

    if (incorrectQuestions.length === 0) {
      toast.info(t("practice.noIncorrectToRetry"));
      return;
    }

    setRetryMode(true);
    setDisplayQuestions(incorrectQuestions);
    setCurrentIndex(0);
    setAnswers({});
    setChecked({});
    setStreak(0);
    setResumeIndex(0);
  };

  const handleExitRetry = () => {
    setRetryMode(false);
    setShuffle(false);
    setMixOptions(false);
    // Rebuild the full list even when Shuffle and Mix were already off.
    setRebuildCount((count) => count + 1);
  };

  const handleReset = () => {
    try {
      if (setId) localStorage.removeItem(positionKey(setId));
    } catch {
      // Storage blocked.
    }
    setCurrentIndex(0);
    setAnswers({});
    setChecked({});
    setStreak(0);
    setResumeIndex(0);
  };

  const handleEditMcqs = () => {
    setEditingQuestionIndex(currentIndex);
  };

  // The editor works on the saved question (original option order, all fields),
  // not on the shuffled copy shown in practice.
  const editingShown = editingQuestionIndex !== null ? displayQuestions[editingQuestionIndex] : undefined;
  const editingSourceIndex = editingShown ? sourceIndexOf(editingShown, mcqs) : -1;
  const editingSource = editingSourceIndex === -1 ? undefined : mcqs[editingSourceIndex];

  const handleSaveQuestion = async (updatedMcq: MCQ) => {
    if (readOnly || !activeSubjectId || !activeMcqSetId) return;
    // Matched by position: older sets can have missing or repeated ids.
    const srcIndex = editingSourceIndex;
    if (srcIndex === -1) return;

    const original = mcqs[srcIndex];
    // Merge so fields the editor doesn't show (like the study tips) are kept.
    const merged: MCQ = { ...original, ...updatedMcq };
    const updated = mcqs.map((q, i) => (i === srcIndex ? merged : q));

    try {
      await updateMcqSet(activeSubjectId, activeMcqSetId, updated);
      // The edited question may have new options: let it be answered again.
      const shownIndex = displayQuestions.findIndex((q) => sourceIndexOf(q, updated) === srcIndex);
      if (shownIndex !== -1) {
        const without = (prev: Record<number, number>) => {
          const next = { ...prev };
          delete next[shownIndex];
          return next;
        };
        setAnswers(without);
        setChecked(without);
      }
      setEditingQuestionIndex(null);
      toast.success(t("practice.questionSaved"));
    } catch (err) {
      // Keep the editor open so the change isn't lost.
      toast.error(err instanceof OfflineError ? err.message : t("practice.saveFailed"));
    }
  };

  const handleJumpTo = (questionNumber: number) => {
    const newIndex = questionNumber - 1;
    if (newIndex >= 0 && newIndex < displayQuestions.length) {
      setEditingQuestionIndex(newIndex);
    }
  };

  const total = displayQuestions.length;
  const current = displayQuestions[currentIndex];
  const selectedAnswer = answers[currentIndex];
  // Once checked, the question is locked and shows its recorded result.
  const checkedAnswer = checked[currentIndex];
  const showAnswer = checkedAnswer !== undefined;
  const isCorrect = current ? checkedAnswer === current.answer : false;

  const answeredCount = Object.keys(checked).length;
  const incorrectCount = Object.entries(checked).filter(([idx, result]) => {
    const idxNum = Number.parseInt(idx);
    return result !== displayQuestions[idxNum]?.answer;
  }).length;
  const correctCount = answeredCount - incorrectCount;
  const allDone = total > 0 && answeredCount === total;
  const isLast = currentIndex === total - 1;
  const firstUnanswered = displayQuestions.findIndex((_, i) => checked[i] === undefined);

  const goPrev = () => setCurrentIndex((i) => Math.max(0, i - 1));
  const goNext = () => setCurrentIndex((i) => Math.min(total - 1, i + 1));
  const pick = (index: number) => {
    if (showAnswer) return;
    setAnswers((prev) => ({ ...prev, [currentIndex]: index }));
  };
  const check = () => {
    if (selectedAnswer === undefined || showAnswer) return;
    setChecked((prev) => ({ ...prev, [currentIndex]: selectedAnswer }));
    setStreak((n) => (selectedAnswer === current?.answer ? n + 1 : 0));
    setStreakIndex(currentIndex);
    setResumeIndex(0);
  };

  // The main action in the bottom bar, depending on where the learner is.
  const primary = !current
    ? null
    : !showAnswer
      ? { label: t("practice.showAnswer"), onClick: check, disabled: selectedAnswer === undefined }
      : !isLast
        ? { label: t("common.next"), onClick: goNext, disabled: false }
        : !allDone && firstUnanswered !== -1
          ? { label: t("practice.goToUnanswered"), onClick: () => setCurrentIndex(firstUnanswered), disabled: false }
          : retryMode
            ? { label: t("practice.exitRetry"), onClick: handleExitRetry, disabled: false }
            : incorrectCount > 0
              ? { label: t("practice.retryIncorrect", { count: incorrectCount }), onClick: handleRetryIncorrect, disabled: false }
              : { label: t("practice.startOver"), onClick: handleReset, disabled: false };

  // Desktop keyboard shortcuts: A–Z pick, Enter checks / moves on, ← → navigate.
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (!current || editingQuestionIndex !== null || isTypingTarget(e)) return;
    const optionIndex = getAnswerIndexForKey(e);
    if (optionIndex !== null) {
      if (optionIndex < current.opts.length) pick(optionIndex);
      return;
    }
    if (e.key === "Enter" && primary && !primary.disabled) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "BUTTON" || tag === "A") return; // let the focused control handle it
      e.preventDefault();
      primary.onClick();
    } else if (e.key === "ArrowRight") goNext();
    else if (e.key === "ArrowLeft") goPrev();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const swipe = useSwipe({ onLeft: goNext, onRight: goPrev });

  if (!current) {
    // Wait for the saved selection to be restored, and for the list to be built.
    if (!isSelectionReady || mcqs.length > 0) return null;
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="max-w-sm text-center">
          <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <BookOpen className="size-7" aria-hidden="true" />
          </span>
          <p className="mb-2 text-xl font-semibold text-foreground">
            {currentSet ? t("practice.emptySetTitle") : t("practice.noFileTitle")}
          </p>
          <p className="mb-6 text-muted-foreground">
            {currentSet ? t("practice.emptySetBody") : t("practice.noFileBody")}
          </p>
          <Button asChild className="h-11 rounded-full px-6">
            <Link href="/mcqs">{t("practice.backToDashboard")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const title = retryMode ? t("practice.retryTitle") : currentSet?.name || t("practice.fallbackSet");
  const subtitle = retryMode
    ? currentSet?.name
    : currentSubject?.name || t("practice.fallbackSubject");

  const menu = (
    <>
      <DropdownMenuCheckboxItem checked={shuffle} onCheckedChange={handleToggleShuffle}>
        <Shuffle aria-hidden="true" /> {t("practice.shuffleQuestions")}
      </DropdownMenuCheckboxItem>
      <DropdownMenuCheckboxItem checked={mixOptions} onCheckedChange={handleToggleMix}>
        <ArrowDownUp aria-hidden="true" /> {t("practice.mixOptions")}
      </DropdownMenuCheckboxItem>
      <DropdownMenuItem
        onSelect={() => {
          setJumpValue(String(currentIndex + 1));
          setJumpOpen(true);
        }}
        disabled={total < 2}
      >
        <Hash aria-hidden="true" /> {t("practice.jumpTo")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      {!retryMode ? (
        <DropdownMenuItem onSelect={handleRetryIncorrect} disabled={incorrectCount === 0}>
          <Undo2 aria-hidden="true" /> {t("practice.retryIncorrect", { count: incorrectCount })}
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem onSelect={handleExitRetry}>
          <Undo2 aria-hidden="true" /> {t("practice.exitRetry")}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onSelect={handleReset} disabled={answeredCount === 0 && Object.keys(answers).length === 0}>
        <RotateCcw aria-hidden="true" /> {t("practice.reset")}
      </DropdownMenuItem>
      {!readOnly && (
        <DropdownMenuItem onSelect={handleEditMcqs}>
          <Pencil aria-hidden="true" /> {t("practice.editQuestion")}
        </DropdownMenuItem>
      )}
      {onOpenMobileSidebar && (
        <DropdownMenuItem onSelect={onOpenMobileSidebar} className="md:hidden">
          <FolderOpen aria-hidden="true" /> {t("practice.switchFile")}
        </DropdownMenuItem>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={onBack}>
        <LogOut aria-hidden="true" /> {t("practice.exit")}
      </DropdownMenuItem>
    </>
  );

  const topBar = (
    <StudyTopBar
      onBack={editingQuestionIndex !== null ? () => setEditingQuestionIndex(null) : onBack}
      title={title}
      subtitle={subtitle}
      progress={{
        value: total ? answeredCount / total : 0,
        label: `${currentIndex + 1} / ${total}`,
        ariaLabel: t("practice.progressAria", { answered: answeredCount, total }),
      }}
      menu={editingQuestionIndex === null ? menu : undefined}
    />
  );

  if (!readOnly && editingQuestionIndex !== null && editingSource) {
    return (
      <StudyScreen topBar={topBar} bodyRef={bodyRef}>
        <StudyBody wide>
          <QuestionEditor
            key={`edit-${editingQuestionIndex}`}
            mode="edit"
            initialData={editingSource}
            onSave={handleSaveQuestion}
            onCancel={() => setEditingQuestionIndex(null)}
            darkMode={darkMode}
            questionNumber={editingQuestionIndex + 1}
            totalQuestions={displayQuestions.length}
            onNext={() => {
              if (editingQuestionIndex < displayQuestions.length - 1) {
                setEditingQuestionIndex(editingQuestionIndex + 1);
              }
            }}
            onPrevious={() => {
              if (editingQuestionIndex > 0) {
                setEditingQuestionIndex(editingQuestionIndex - 1);
              }
            }}
            onJumpTo={handleJumpTo}
          />
        </StudyBody>
      </StudyScreen>
    );
  }

  const optionState = (index: number): OptionState => {
    if (!showAnswer) return selectedAnswer === index ? "selected" : "idle";
    if (index === current.answer) return checkedAnswer === index ? "correct" : "missed";
    if (index === checkedAnswer) return "wrong";
    return "dim";
  };

  const aside = (
    <>
      <SideCard title={t("practice.statsTitle")}>
        <StatRow label={t("practice.statAnswered")} value={`${answeredCount} / ${total}`} />
        <StatRow label={t("practice.statCorrect")} value={correctCount} tone="good" />
        <StatRow label={t("practice.statIncorrect")} value={incorrectCount} tone={incorrectCount ? "bad" : undefined} />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant={shuffle ? "default" : "outline"} className="rounded-full" onClick={handleToggleShuffle} aria-pressed={shuffle}>
            <Shuffle className="size-4" aria-hidden="true" /> {shuffle ? t("practice.shuffled") : t("practice.ordered")}
          </Button>
          <Button size="sm" variant={mixOptions ? "default" : "outline"} className="rounded-full" onClick={handleToggleMix} aria-pressed={mixOptions}>
            {mixOptions ? t("practice.mixed") : t("practice.original")}
          </Button>
        </div>
      </SideCard>
      <SideCard title={t("practice.shortcutsTitle")}>
        <KeyHint keys={["A", "B", "C", "D"]} label={t("practice.keySelect")} />
        <KeyHint keys={["Enter"]} label={t("practice.keyCheck")} />
        <KeyHint keys={["←", "→"]} label={t("practice.keyNav")} />
      </SideCard>
    </>
  );

  const bottomBar = (
    <StudyBottomBar>
      <Button
        variant="outline"
        size="icon"
        className="size-12 shrink-0 rounded-xl"
        onClick={goPrev}
        disabled={currentIndex === 0}
        aria-label={t("common.previous")}
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </Button>
      {primary && (
        <Button
          className="h-12 min-w-0 flex-1 rounded-xl text-base font-semibold"
          onClick={primary.onClick}
          disabled={primary.disabled}
        >
          <span className="truncate">{primary.label}</span>
        </Button>
      )}
      <Button
        variant="outline"
        size="icon"
        className="size-12 shrink-0 rounded-xl"
        onClick={goNext}
        disabled={isLast}
        aria-label={t("common.next")}
      >
        <ChevronRight className="size-5" aria-hidden="true" />
      </Button>
    </StudyBottomBar>
  );

  return (
    <StudyScreen topBar={topBar} bodyRef={bodyRef}>
      <StudyBody aside={aside} bottomBar={bottomBar}>
        <div {...swipe} className="space-y-5">
          {resumeIndex > 0 && resumeIndex < total && currentIndex === 0 && answeredCount === 0 && (
            <div className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-3 motion-safe:animate-in motion-safe:fade-in-0">
              <History className="size-5 shrink-0 text-primary" aria-hidden="true" />
              <p className="min-w-0 flex-1 text-sm">{t("practice.resumeBody", { number: resumeIndex + 1 })}</p>
              <Button
                size="sm"
                className="h-9 shrink-0 rounded-full"
                onClick={() => {
                  setCurrentIndex(resumeIndex);
                  setResumeIndex(0);
                }}
              >
                {t("practice.resume")}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-9 shrink-0 rounded-full"
                onClick={() => setResumeIndex(0)}
                aria-label={t("common.dismiss")}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
          )}
          <div key={currentIndex} className="space-y-5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">
                {t("practice.questionOf", { current: currentIndex + 1, total })}
              </p>
              <QuestionText html={current.q || ""} />
            </div>

            <div className="grid gap-2.5" role="group" aria-label={t("practice.optionsAria")}>
              {current.opts.map((option, index) => {
                const state = optionState(index);
                return (
                  <OptionCard
                    key={index}
                    letter={String.fromCharCode(65 + index)}
                    html={option}
                    state={state}
                    disabled={showAnswer}
                    onClick={() => pick(index)}
                    srStatus={
                      state === "correct" || state === "missed"
                        ? t("practice.correctAnswerSr")
                        : state === "wrong"
                          ? t("practice.yourAnswerIncorrectSr")
                          : undefined
                    }
                  />
                );
              })}
            </div>

            {showAnswer && (
              <div className="space-y-3">
                {isCorrect && streak >= 3 && streakIndex === currentIndex && (
                  <p className="mx-auto w-fit rounded-full bg-amber-500/15 px-3 py-1 text-sm font-bold text-amber-700 study-pop dark:text-amber-300" role="status">
                    🔥 {t("practice.streak", { count: streak })}
                  </p>
                )}
                <ResultBanner correct={isCorrect} title={isCorrect ? t("practice.correct") : t("practice.incorrect")}>
                  {!isCorrect && (
                    <>
                      {t("practice.correctAnswerLabel")}{" "}
                      <span className="font-semibold">
                        <SafeHtml html={current.opts[current.answer]} />
                      </span>
                    </>
                  )}
                </ResultBanner>
                {current.explanation && (
                  <ExpandCard
                    key={`exp-${currentIndex}`}
                    title={t("practice.explanationTitle")}
                    icon={<BookOpen className="size-4 text-primary" aria-hidden="true" />}
                    defaultOpen={!isCorrect}
                  >
                    <SafeHtml as="div" html={current.explanation} className="break-words whitespace-pre-wrap text-foreground/90" />
                  </ExpandCard>
                )}
                {hasStudyTips(current) && (
                  <ExpandCard
                    key={`tips-${currentIndex}`}
                    title={t("practice.tipsTitle")}
                    icon={<Lightbulb className="size-4 text-amber-500" aria-hidden="true" />}
                  >
                    <StudyTips easy={current.easy} keywords={current.keywords} memory={current.memory} />
                  </ExpandCard>
                )}
              </div>
            )}
          </div>

          {allDone && (
            <section className="rounded-2xl border bg-card p-4 motion-safe:animate-in motion-safe:fade-in-0">
              <div className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Trophy className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{t("practice.sessionDoneTitle")}</p>
                  <p className="text-sm text-muted-foreground">
                    {t("practice.sessionDoneBody", { correct: correctCount, total })}
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {!retryMode && incorrectCount > 0 && (
                  <Button className="h-11 rounded-xl bg-orange-600 text-white hover:bg-orange-700" onClick={handleRetryIncorrect}>
                    {t("practice.retryIncorrect", { count: incorrectCount })}
                  </Button>
                )}
                {retryMode && (
                  <Button className="h-11 rounded-xl" onClick={handleExitRetry}>
                    {t("practice.exitRetry")}
                  </Button>
                )}
                <Button variant="outline" className="h-11 rounded-xl" onClick={handleReset}>
                  {t("practice.startOver")}
                </Button>
              </div>
            </section>
          )}

          {/* Phones: the counters the side panel shows on desktop. */}
          <p className="text-center text-xs text-muted-foreground lg:hidden">
            {t("practice.answered", { answered: answeredCount, total })}
            {incorrectCount > 0 && (
              <span className="font-semibold text-red-600 dark:text-red-400">
                {" · "}
                {t("practice.incorrectSoFar", { count: incorrectCount })}
              </span>
            )}
          </p>
        </div>
      </StudyBody>

      <Dialog open={jumpOpen} onOpenChange={setJumpOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("practice.jumpTo")}</DialogTitle>
            <DialogDescription>{t("practice.jumpHint", { total })}</DialogDescription>
          </DialogHeader>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Math.round(Number(jumpValue));
              if (!Number.isFinite(n)) return;
              setCurrentIndex(Math.min(total, Math.max(1, n)) - 1);
              setJumpOpen(false);
            }}
          >
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={total}
              value={jumpValue}
              onChange={(e) => setJumpValue(e.target.value)}
              aria-label={t("practice.jumpTo")}
              autoFocus
              className="h-12 min-w-0 flex-1 rounded-xl border bg-background px-3 text-center text-lg font-bold tabular-nums focus:ring-[3px] focus:ring-ring/50 focus:outline-none"
            />
            <Button type="submit" className="h-12 rounded-xl px-6">
              {t("practice.jumpGo")}
            </Button>
          </form>
          {firstUnanswered !== -1 && firstUnanswered !== currentIndex && (
            <Button
              variant="outline"
              className="h-11 rounded-xl"
              onClick={() => {
                setCurrentIndex(firstUnanswered);
                setJumpOpen(false);
              }}
            >
              {t("practice.goToUnanswered")} ({firstUnanswered + 1})
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </StudyScreen>
  );
}
