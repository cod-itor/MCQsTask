"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Clock, Flag, LayoutGrid, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import type { ExamState } from "@/lib/types";
import { getAnswerIndexForKey } from "@/lib/exam-keys";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import {
  KeyHint,
  OptionCard,
  Segmented,
  QuestionText,
  SideCard,
  StudyBody,
  StudyBottomBar,
  StudyScreen,
  StudyTopBar,
  isTypingTarget,
  useSwipe,
} from "@/components/study/study-ui";

interface ExamTestProps {
  state: ExamState;
  /** Updates the exam from its latest value, so quick updates never overwrite each other. */
  setState: (update: (prev: ExamState) => ExamState) => void;
  onComplete: () => void;
  /** Leaves the exam without showing results. */
  onExit: () => void;
  darkMode?: boolean;
}

export default function ExamTest({
  state,
  setState,
  onComplete,
  onExit,
}: ExamTestProps) {
  const t = useT();
  const [showTimeWarning, setShowTimeWarning] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  // Questions marked to come back to (this screen only; not part of the results).
  const [flagged, setFlagged] = useState<Set<number>>(() => new Set());
  // Navigator filter (large exams): all, unanswered, flagged or answered questions.
  const [navFilter, setNavFilter] = useState<"all" | "unanswered" | "flagged" | "answered">("all");
  const hasCompletedRef = useRef(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Get shuffled options from state (already created in exam setup)
  const shuffledOptions = state.shuffledOptions || {};

  // Prevent navigation away from exam
  useEffect(() => {
    if (!state.isActive) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = t("exam.leaveWarning");
      return e.returnValue;
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [state.isActive, t]);

  // Countdown: one steady interval for the whole exam (not restarted by clicks).
  useEffect(() => {
    if (!state.isActive) return;

    const timer = setInterval(() => {
      setState((prev) => {
        if (!prev.isActive) return prev;
        const timeRemaining = Math.max(0, prev.timeRemaining - 1);
        return { ...prev, timeRemaining, isActive: timeRemaining > 0 };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [state.isActive, setState]);

  // Submit automatically when time runs out.
  useEffect(() => {
    if (state.timeRemaining > 0 || hasCompletedRef.current) return;
    hasCompletedRef.current = true;
    localStorage.removeItem("examState");
    sessionStorage.setItem("examState", JSON.stringify(state));
    onComplete();
  }, [state, onComplete]);

  // Five-minute warning.
  useEffect(() => {
    if (state.timeRemaining === 300) {
      setShowTimeWarning(true);
    }
  }, [state.timeRemaining]);

  // Opening the navigator shows the current question's number (long exams).
  useEffect(() => {
    if (!navigatorOpen) return;
    const id = window.setTimeout(() => {
      document
        .querySelector('[data-exam-nav] [aria-current="step"]')
        ?.scrollIntoView({ block: "center" });
    }, 120);
    return () => window.clearTimeout(id);
  }, [navigatorOpen]);

  // A new question starts at the top of the screen.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [state.currentQuestion]);

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (isTypingTarget(e)) return;
      // A-Z selects an option (A=0, B=1, C=2, etc.)
      const optionIndex = getAnswerIndexForKey(e);
      if (optionIndex !== null) {
        const currentShuffled = shuffledOptions[state.currentQuestion];
        if (currentShuffled && optionIndex < currentShuffled.shuffled.length) {
          const originalIndex = currentShuffled.mapping[optionIndex];
          handleAnswer(originalIndex);
        }
        return;
      }
      if (e.key === "ArrowRight") {
        handleNext();
      }
      if (e.key === "ArrowLeft") {
        handlePrevious();
      }
    };

    window.addEventListener("keydown", handleKeyPress);
    return () => window.removeEventListener("keydown", handleKeyPress);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.currentQuestion, shuffledOptions]);

  const current = state.questions[state.currentQuestion];
  const minutes = Math.floor(state.timeRemaining / 60);
  const seconds = state.timeRemaining % 60;
  const selectedAnswer = state.answers[state.currentQuestion];
  const total = state.questions.length;
  const answeredCount = Object.keys(state.answers).length;
  const unansweredCount = total - answeredCount;
  const isLast = state.currentQuestion === total - 1;

  const handleAnswer = (optionIndex: number) => {
    setState((prev) =>
      prev.isActive
        ? { ...prev, answers: { ...prev.answers, [prev.currentQuestion]: optionIndex } }
        : prev
    );
  };

  const handleNext = () => {
    setState((prev) =>
      prev.currentQuestion < prev.questions.length - 1
        ? { ...prev, currentQuestion: prev.currentQuestion + 1 }
        : prev
    );
  };

  const handlePrevious = () => {
    setState((prev) =>
      prev.currentQuestion > 0 ? { ...prev, currentQuestion: prev.currentQuestion - 1 } : prev
    );
  };

  const goTo = (index: number) => {
    setState((prev) => ({ ...prev, currentQuestion: index }));
    setNavigatorOpen(false);
  };

  const toggleFlag = () => {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(state.currentQuestion)) next.delete(state.currentQuestion);
      else next.add(state.currentQuestion);
      return next;
    });
  };

  const handleSubmit = () => {
    if (hasCompletedRef.current) return;
    hasCompletedRef.current = true;
    sessionStorage.setItem("examState", JSON.stringify(state));
    localStorage.removeItem("examState");
    onComplete();
  };

  // Submitting with questions left asks first; a complete exam submits right away.
  const requestSubmit = () => {
    setNavigatorOpen(false);
    if (unansweredCount > 0) setShowSubmitConfirm(true);
    else handleSubmit();
  };

  // Confirmed in the "Leave Exam?" dialog: leave without results.
  const handleExitExam = () => {
    hasCompletedRef.current = true;
    localStorage.removeItem("examState");
    setShowExitConfirm(false);
    onExit();
  };

  const swipe = useSwipe({ onLeft: handleNext, onRight: handlePrevious });

  if (!current) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-foreground">{t("exam.loading")}</p>
      </div>
    );
  }

  const timeText = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  const timeTone =
    state.timeRemaining <= 60 ? "danger" : state.timeRemaining <= 300 ? "warn" : "normal";
  const isFlagged = flagged.has(state.currentQuestion);

  const timer = (
    <span
      role="timer"
      aria-label={t("exam.timeLeftAria", { time: timeText })}
      className={cn(
        "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 font-mono text-sm font-bold tabular-nums transition-colors sm:text-base",
        timeTone === "normal" && "bg-secondary text-secondary-foreground",
        timeTone === "warn" && "bg-amber-500/15 text-amber-700 dark:text-amber-300",
        timeTone === "danger" && "bg-red-600 text-white motion-safe:animate-pulse"
      )}
    >
      <Clock className="size-4" aria-hidden="true" />
      {timeText}
    </span>
  );

  const navIndices = state.questions
    .map((_, index) => index)
    .filter((index) => {
      const answered = state.answers[index] !== undefined;
      if (navFilter === "unanswered") return !answered;
      if (navFilter === "answered") return answered;
      if (navFilter === "flagged") return flagged.has(index);
      return true;
    });

  const navigatorGrid = (
    <div className="space-y-3">
      <Segmented
        value={navFilter}
        onChange={setNavFilter}
        label={t("exam.navFilterLabel")}
        size="sm"
        options={[
          { value: "all", label: t("exam.navAll") },
          { value: "unanswered", label: `${t("exam.navUnanswered")} ${unansweredCount}` },
          { value: "flagged", label: `${t("exam.navFlagged")} ${flagged.size}` },
        ]}
      />
      {navIndices.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t("exam.navEmpty")}</p>
      ) : (
      <div className="-mx-1 max-h-[min(50vh,22rem)] overflow-y-auto overscroll-contain px-1 pt-2 pb-1">
      <div className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-5">
        {navIndices.map((index) => {
          const answered = state.answers[index] !== undefined;
          const isCurrent = index === state.currentQuestion;
          const isFlag = flagged.has(index);
          return (
            <button
              key={index}
              type="button"
              onClick={() => goTo(index)}
              aria-label={
                isFlag
                  ? t("exam.questionNavFlagged", { number: index + 1 })
                  : t(answered ? "exam.questionNavAnswered" : "exam.questionNav", { number: index + 1 })
              }
              aria-current={isCurrent ? "step" : undefined}
              className={cn(
                "relative flex h-11 items-center justify-center rounded-xl border text-sm font-semibold tabular-nums transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                isCurrent
                  ? "border-primary bg-primary text-primary-foreground"
                  : answered
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                    : "border-border bg-secondary text-muted-foreground hover:bg-accent"
              )}
            >
              {index + 1}
              {isFlag && (
                <Flag
                  className="absolute -top-1.5 -right-1.5 size-4 rounded-full bg-amber-500 p-0.5 text-white"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
      </div>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-primary" />{t("exam.legendCurrent")}</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded border border-emerald-500/40 bg-emerald-500/15" />{t("exam.legendAnswered")}</span>
        <span className="flex items-center gap-1.5"><span className="size-3 rounded border bg-secondary" />{t("exam.legendUnanswered")}</span>
        <span className="flex items-center gap-1.5"><Flag className="size-3 text-amber-500" aria-hidden="true" />{t("exam.legendFlagged")}</span>
      </div>
    </div>
  );

  const aside = (
    <>
      <SideCard title={t("exam.navigatorTitle")}>
        {navigatorGrid}
        <Button className="mt-4 h-11 w-full rounded-xl" variant="outline" onClick={requestSubmit}>
          <Send className="size-4" aria-hidden="true" /> {t("exam.submit")}
        </Button>
      </SideCard>
      <SideCard>
        <KeyHint keys={["A", "B", "C", "D"]} label={t("practice.keySelect")} />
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
        onClick={handlePrevious}
        disabled={state.currentQuestion === 0}
        aria-label={t("common.previous")}
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </Button>
      <Button
        variant="outline"
        className="h-12 shrink-0 rounded-xl px-3 lg:hidden"
        onClick={() => setNavigatorOpen(true)}
        aria-label={t("exam.openNavigator")}
      >
        <LayoutGrid className="size-5" aria-hidden="true" />
        <span className="tabular-nums">{answeredCount}/{total}</span>
      </Button>
      {isLast ? (
        <Button
          className="h-12 min-w-0 flex-1 rounded-xl bg-emerald-600 text-base font-semibold text-white hover:bg-emerald-700"
          onClick={requestSubmit}
        >
          <Send className="size-4" aria-hidden="true" /> <span className="truncate">{t("exam.submit")}</span>
        </Button>
      ) : (
        <Button className="h-12 min-w-0 flex-1 rounded-xl text-base font-semibold" onClick={handleNext}>
          <span className="truncate">{t("common.next")}</span>
        </Button>
      )}
    </StudyBottomBar>
  );

  return (
    <StudyScreen
      bodyRef={bodyRef}
      topBar={
        <StudyTopBar
          onBack={() => setShowExitConfirm(true)}
          backIcon="close"
          backLabel={t("exam.exit")}
          title={t("exam.title")}
          subtitle={t("exam.answered", { answered: answeredCount, total })}
          progress={{
            value: total ? answeredCount / total : 0,
            label: `${state.currentQuestion + 1} / ${total}`,
            ariaLabel: t("practice.progressAria", { answered: answeredCount, total }),
          }}
          extra={timer}
        />
      }
    >
      <StudyBody aside={aside} bottomBar={bottomBar}>
        <div
          {...swipe}
          key={state.currentQuestion}
          className="space-y-5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-muted-foreground">
                {t("practice.questionOf", { current: state.currentQuestion + 1, total })}
              </p>
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleFlag}
                aria-pressed={isFlagged}
                className={cn(
                  "-my-1 h-9 rounded-full px-3 text-xs",
                  isFlagged && "bg-amber-500/15 text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
                )}
              >
                <Flag className={cn("size-4", isFlagged && "fill-current")} aria-hidden="true" />
                {isFlagged ? t("exam.unflag") : t("exam.flag")}
              </Button>
            </div>
            <QuestionText html={current.q} />
          </div>

          <div className="grid gap-2.5" role="group" aria-label={t("practice.optionsAria")}>
            {shuffledOptions[state.currentQuestion]?.shuffled.map((option, displayIndex) => {
              const originalIndex = shuffledOptions[state.currentQuestion].mapping[displayIndex];
              return (
                <OptionCard
                  key={displayIndex}
                  letter={String.fromCharCode(65 + displayIndex)}
                  html={option}
                  state={selectedAnswer === originalIndex ? "selected" : "idle"}
                  onClick={() => handleAnswer(originalIndex)}
                />
              );
            })}
          </div>
        </div>
      </StudyBody>

      {/* Phones: question navigator as a bottom sheet. */}
      <Drawer open={navigatorOpen} onOpenChange={setNavigatorOpen}>
        <DrawerContent className="pb-[env(safe-area-inset-bottom)]">
          <DrawerHeader className="text-left">
            <DrawerTitle>{t("exam.navigatorTitle")}</DrawerTitle>
            <DrawerDescription>{t("exam.answered", { answered: answeredCount, total })}</DrawerDescription>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pb-4" data-exam-nav>
            {navigatorGrid}
            <Button className="mt-4 h-12 w-full rounded-xl" onClick={requestSubmit}>
              <Send className="size-4" aria-hidden="true" /> {t("exam.submit")}
            </Button>
          </div>
        </DrawerContent>
      </Drawer>

      <AlertDialog open={showTimeWarning} onOpenChange={setShowTimeWarning}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-amber-700 dark:text-amber-300">{t("exam.timeWarningTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("exam.timeWarningBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction className="bg-amber-600 text-white hover:bg-amber-700">
              {t("exam.continueExam")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showExitConfirm} onOpenChange={setShowExitConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("exam.leaveTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("exam.leaveBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.continue")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleExitExam} className="bg-red-600 text-white hover:bg-red-700">
              {t("exam.leave")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showSubmitConfirm} onOpenChange={setShowSubmitConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("exam.submitConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("exam.submitConfirmBody", { count: unansweredCount })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("exam.keepGoing")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleSubmit}>{t("exam.submit")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </StudyScreen>
  );
}
