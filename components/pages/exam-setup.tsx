"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Clock, ListChecks, Minus, Plus, Timer } from "lucide-react";
import { useSubjects } from "@/lib/subject-context";
import { useT } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ExamSetupProps {
  onStart: (duration: number, numQuestions: number) => void;
  onBack: () => void;
  darkMode: boolean;
}

const DURATION_OPTIONS = [5, 10, 15, 30, 45, 60, 90, 120, 180];
const QUESTION_PRESETS = [10, 20, 50, 100];
/** Default question count: 20, or the whole set when it is smaller. */
const DEFAULT_QUESTIONS = 20;

export default function ExamSetup({ onStart, onBack }: ExamSetupProps) {
  const t = useT();
  const { activeSubjectId, activeMcqSetId, getMcqSet, subjects } = useSubjects();
  const currentSubject = subjects.find((s) => s.id === activeSubjectId);
  const currentSet = getMcqSet(activeSubjectId, activeMcqSetId);
  const totalQuestions = currentSet ? currentSet.mcqs.length : 0;

  const [duration, setDuration] = useState(30);
  const [numQuestions, setNumQuestions] = useState(
    Math.min(DEFAULT_QUESTIONS, totalQuestions)
  );
  const [questionInput, setQuestionInput] = useState(
    String(Math.min(DEFAULT_QUESTIONS, totalQuestions))
  );

  // The selected file can arrive after the first render (it is restored after a
  // refresh): fill in the default question count once it does.
  useEffect(() => {
    if (numQuestions === 0 || numQuestions > totalQuestions) {
      const next = Math.min(DEFAULT_QUESTIONS, totalQuestions);
      setNumQuestions(next);
      setQuestionInput(String(next));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalQuestions]);

  /** Keeps the count between 1 and the number of questions in the set. */
  const commitQuestions = (raw: number) => {
    let value = raw;
    if (Number.isNaN(value) || value < 1) value = 1;
    else if (value > totalQuestions) value = totalQuestions;
    setNumQuestions(value);
    setQuestionInput(String(value));
  };

  const handleStart = () => {
    if (duration > 0 && numQuestions > 0 && numQuestions <= totalQuestions) {
      onStart(duration, numQuestions);
    }
  };

  const secondsPerQuestion = numQuestions > 0 ? Math.round((duration * 60) / numQuestions) : 0;
  const canStart = !!activeSubjectId && totalQuestions > 0;

  return (
    <div className="min-h-screen bg-background pt-24 md:pt-28">
      <div className="mx-auto w-full max-w-xl px-4 pb-32 md:pb-12">
        <div className="mb-5 flex items-center gap-2">
          <Button variant="ghost" size="icon" className="size-10 shrink-0 rounded-full" onClick={onBack} aria-label={t("common.back")}>
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight">{t("examSetup.title")}</h1>
            <p className="truncate text-sm text-muted-foreground">
              {currentSubject?.name
                ? `${currentSubject.name} · ${currentSet?.name || t("examSetup.setFallback")}`
                : t("examSetup.configure")}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {/* Set summary */}
          <div className="flex items-center gap-3 rounded-2xl border bg-card p-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ListChecks className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{currentSet?.name || currentSubject?.name || t("examSetup.noSubject")}</p>
              <p className="text-sm text-muted-foreground">{t("examSetup.available", { count: totalQuestions })}</p>
            </div>
          </div>

          {/* Duration */}
          <section className="rounded-2xl border bg-card p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
                {t("examSetup.duration")}
              </h2>
              <span className="text-sm font-bold text-primary tabular-nums">{t("examSetup.minutes", { count: duration })}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label={t("examSetup.duration")}>
              {DURATION_OPTIONS.map((time) => (
                <button
                  key={time}
                  type="button"
                  role="radio"
                  aria-checked={duration === time}
                  onClick={() => setDuration(time)}
                  className={cn(
                    "h-11 rounded-xl border text-sm font-semibold tabular-nums transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                    duration === time
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background hover:bg-accent"
                  )}
                >
                  {t("examSetup.minutesShort", { count: time })}
                </button>
              ))}
            </div>
            <input
              type="range"
              min="5"
              max="180"
              step="5"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              aria-label={t("examSetup.duration")}
              className="mt-4 h-2 w-full cursor-pointer accent-primary"
            />
            <div className="mt-1 flex justify-between text-xs text-muted-foreground">
              <span>{t("examSetup.minutesShort", { count: 5 })}</span>
              <span>{t("examSetup.minutesShort", { count: 180 })}</span>
            </div>
          </section>

          {/* Number of questions */}
          <section className="rounded-2xl border bg-card p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <ListChecks className="size-4 text-muted-foreground" aria-hidden="true" />
              <label htmlFor="exam-question-count">{t("examSetup.numQuestions")}</label>
            </h2>
            <div className="mb-3 grid grid-cols-5 gap-2" role="radiogroup" aria-label={t("examSetup.numQuestions")}>
              {[...QUESTION_PRESETS.filter((n) => n < totalQuestions), totalQuestions].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={numQuestions === n}
                  disabled={totalQuestions === 0}
                  onClick={() => commitQuestions(n)}
                  className={cn(
                    "h-11 rounded-xl border px-1 text-sm font-semibold tabular-nums transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50",
                    numQuestions === n
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background hover:bg-accent"
                  )}
                >
                  {n === totalQuestions ? t("examSetup.allCount", { count: n }) : n}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                className="size-12 shrink-0 rounded-xl"
                onClick={() => commitQuestions(numQuestions - 1)}
                disabled={numQuestions <= 1}
                aria-label={t("examSetup.fewer")}
              >
                <Minus className="size-5" aria-hidden="true" />
              </Button>
              <input
                id="exam-question-count"
                type="number"
                inputMode="numeric"
                min={1}
                max={totalQuestions}
                value={questionInput}
                onChange={(e) => {
                  setQuestionInput(e.target.value);
                }}
                onBlur={() => commitQuestions(questionInput ? Number(questionInput) : 1)}
                className="h-12 w-full min-w-0 flex-1 rounded-xl border bg-background px-3 text-center text-lg font-bold tabular-nums focus:ring-[3px] focus:ring-ring/50 focus:outline-none"
              />
              <Button
                variant="outline"
                size="icon"
                className="size-12 shrink-0 rounded-xl"
                onClick={() => commitQuestions(numQuestions + 1)}
                disabled={numQuestions >= totalQuestions}
                aria-label={t("examSetup.more")}
              >
                <Plus className="size-5" aria-hidden="true" />
              </Button>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>{t("examSetup.ofTotal", { total: totalQuestions })}</span>
              <span className="text-xs">{t("examSetup.randomHint")}</span>
            </div>
          </section>

          <div className="flex items-center gap-2 rounded-2xl bg-secondary/60 px-4 py-3 text-sm">
            <Timer className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="text-muted-foreground">{t("examSetup.timePerQuestion")}</span>
            <span className="ml-auto font-semibold tabular-nums">{t("examSetup.seconds", { count: secondsPerQuestion })}</span>
          </div>

          {/* Desktop: start button in place. */}
          <Button
            onClick={handleStart}
            disabled={!canStart}
            className="hidden h-12 w-full rounded-xl text-base font-semibold md:flex"
          >
            {t("examSetup.start")}
          </Button>
        </div>
      </div>

      {/* Phones: start button in the thumb zone. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <Button onClick={handleStart} disabled={!canStart} className="h-12 w-full rounded-xl text-base font-semibold">
          {t("examSetup.start")}
        </Button>
      </div>
    </div>
  );
}
