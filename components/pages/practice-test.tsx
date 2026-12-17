"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useSubjects } from "@/lib/subject-context";
import { SafeHtml } from "@/components/safe-html";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { QuestionEditor } from "@/components/MCQEditorPage/question-editor";
import type { MCQ } from "@/lib/types";
import { shuffleArray } from "@/lib/shuffle";
import { Check, X } from "lucide-react";
import { useAttemptSaver } from "@/lib/progress/use-attempt-saver";
import { useT } from "@/lib/i18n/client";
import { OfflineError } from "@/lib/offline/require-online";
import { hasUniqueIds, resultsWithUniqueIds } from "@/lib/question-keys";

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
  originalOpts: string[];
  originalAnswer: number;
}

const EMPTY_MCQS: MCQ[] = [];

/** Builds the question shown in practice, optionally with its options mixed. */
const toDisplayQuestion = (q: MCQ, mixOptions: boolean, srcIndex: number): ShuffledQuestion => {
  if (mixOptions) {
    // Create array of [option, originalIndex] pairs
    const shuffledOptions = shuffleArray(q.opts.map((opt, idx) => ({ opt, idx })));
    return {
      id: q.id,
      srcIndex,
      q: q.q,
      opts: shuffledOptions.map((item) => item.opt),
      // Find new position of correct answer
      answer: shuffledOptions.findIndex((item) => item.idx === q.answer),
      explanation: q.explanation,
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
  // Bumped to rebuild the question list on demand (e.g. when leaving retry mode).
  const [rebuildCount, setRebuildCount] = useState(0);

  const mcqsRef = useRef(mcqs);
  mcqsRef.current = mcqs;

  // ---- Progress: one attempt per practice run ----
  // A run ends when every shown question is checked, or when it's left part-way
  // (new file, Shuffle/Mix, retry, leaving the page) with at least one answer checked.
  const saveAttempt = useAttemptSaver();
  const runRef = useRef({ startedAt: Date.now(), saved: false });
  const latestRunRef = useRef({ displayQuestions, checked, setId });
  latestRunRef.current = { displayQuestions, checked, setId };
  const finishRun = useRef(() => {});
  finishRun.current = () => {
    const run = runRef.current;
    const latest = latestRunRef.current;
    if (run.saved || !latest.setId) return;
    const results = Object.entries(latest.checked)
      .map(([idx, picked]) => {
        const q = latest.displayQuestions[Number(idx)];
        return q ? { questionId: q.id, correct: picked === q.answer } : null;
      })
      .filter((r): r is { questionId: string; correct: boolean } => r !== null);
    if (results.length === 0) return;
    run.saved = true;
    saveAttempt({
      practiceSetId: latest.setId,
      mode: "practice",
      score: results.filter((r) => r.correct).length,
      total: results.length,
      durationMs: Math.max(0, Date.now() - run.startedAt),
      // Per-question results only where the id names exactly one question.
      results: resultsWithUniqueIds(results, mcqsRef.current),
    });
  };
  const startRun = () => {
    finishRun.current();
    runRef.current = { startedAt: Date.now(), saved: false };
  };
  // Leaving the page part-way still counts.
  useEffect(() => () => finishRun.current(), []);

  // Hide navbar on mobile only when component mounts
  useEffect(() => {
    const handleResize = () => {
      // Only hide navbar on mobile (< 768px)
      if (window.innerWidth < 768) {
        document.body.classList.add("exam-mode");
        document.documentElement.classList.add("exam-mode");
      } else {
        document.body.classList.remove("exam-mode");
        document.documentElement.classList.remove("exam-mode");
      }
    };

    // Initial check
    handleResize();
    window.scrollTo(0, 0);

    // Listen for window resize
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      document.body.classList.remove("exam-mode");
      document.documentElement.classList.remove("exam-mode");
    };
  }, []);

  // Build the question list (and reset progress) on first load, when the file
  // changes, when Shuffle/Mix is toggled, or when leaving retry mode.
  useEffect(() => {
    startRun();
    let questions = mcqsRef.current.map((q, srcIndex) => ({ q, srcIndex }));

    // Shuffle questions if enabled
    if (shuffle) {
      questions = shuffleArray(questions);
    }

    setDisplayQuestions(questions.map(({ q, srcIndex }) => toDisplayQuestion(q, mixOptions, srcIndex)));
    setCurrentIndex(0);
    setAnswers({});
    setChecked({});
  }, [shuffle, mixOptions, setId, rebuildCount]);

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

  // Every question checked: the run is finished.
  useEffect(() => {
    const count = Object.keys(checked).length;
    if (count > 0 && count >= displayQuestions.length) finishRun.current();
  }, [checked, displayQuestions.length]);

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

    startRun();
    setRetryMode(true);
    setDisplayQuestions(incorrectQuestions);
    setCurrentIndex(0);
    setAnswers({});
    setChecked({});
  };

  const handleExitRetry = () => {
    setRetryMode(false);
    setShuffle(false);
    setMixOptions(false);
    // Rebuild the full list even when Shuffle and Mix were already off.
    setRebuildCount((count) => count + 1);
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

  const current = displayQuestions[currentIndex];
  if (!current) {
    // Wait for the saved selection to be restored, and for the list to be built.
    if (!isSelectionReady || mcqs.length > 0) return null;
    return (
      <div
        className={`min-h-screen flex items-center justify-center p-4 ${
          "bg-background"
        }`}
      >
        <div className="text-center max-w-sm">
          <p
            className={`text-xl font-semibold mb-2 ${
              "text-gray-800 dark:text-slate-200"
            }`}
          >
            {currentSet ? t("practice.emptySetTitle") : t("practice.noFileTitle")}
          </p>
          <p className={`mb-6 ${"text-muted-foreground"}`}>
            {currentSet
              ? t("practice.emptySetBody")
              : t("practice.noFileBody")}
          </p>
          <Button asChild variant="outline" className={"dark:bg-slate-800 dark:text-white"}>
            <Link href="/mcqs">{t("practice.backToDashboard")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const selectedAnswer = answers[currentIndex];
  // Once checked, the question is locked and shows its recorded result.
  const checkedAnswer = checked[currentIndex];
  const showAnswer = checkedAnswer !== undefined;
  const isCorrect = checkedAnswer === current.answer;

  const answeredCount = Object.keys(checked).length;
  const incorrectCount = Object.entries(checked).filter(([idx, result]) => {
    const idxNum = Number.parseInt(idx);
    return result !== displayQuestions[idxNum]?.answer;
  }).length;

  return (
    <div
      className={`md:min-h-screen fixed md:static inset-0 md:inset-auto z-40 md:z-auto overflow-y-auto transition-colors duration-300 ${
        "bg-background"
      }`}
    >
      {/* Phones: full-screen (navbar hidden). Desktop: clear the fixed 80px navbar. */}
      <div className="p-4 py-8 md:pt-28">
        <div className="max-w-2xl mx-auto">
          <div className="flex justify-between items-center mb-6 flex-wrap gap-2">
            <h1
              className={`text-2xl font-bold ${
                "text-foreground"
              }`}
            >
              {retryMode
                ? t("practice.retryTitle")
                : `${currentSubject?.name || t("practice.fallbackSubject")} > ${currentSet?.name || t("practice.fallbackSet")}`}
            </h1>
            <div className="flex gap-2 flex-wrap">
              {!readOnly && (
                <Button variant="outline" onClick={handleEditMcqs}>
                  {t("practice.editQuestion")}
                </Button>
              )}
              <Button variant="outline" onClick={onBack}>
                {t("common.back")}
              </Button>
              {onOpenMobileSidebar && (
                <Button variant="outline" onClick={onOpenMobileSidebar}>
                  {t("practice.menu")}
                </Button>
              )}
            </div>
          </div>

          {!readOnly && editingQuestionIndex !== null && editingSource ? (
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
          ) : (
            <>
              <Card className={""}>
                <CardContent className="pt-6 space-y-4">
                  <div className="flex justify-between items-center">
                    <span
                      className={`text-sm font-semibold ${
                        "text-gray-600 dark:text-slate-300"
                      }`}
                    >
                      {t("practice.questionOf", { current: currentIndex + 1, total: displayQuestions.length })}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant={shuffle ? "default" : "outline"}
                        onClick={handleToggleShuffle}
                        className="text-xs"
                      >
                        {shuffle ? t("practice.shuffled") : t("practice.ordered")}
                      </Button>
                      <Button
                        size="sm"
                        variant={mixOptions ? "default" : "outline"}
                        onClick={handleToggleMix}
                        className="text-xs"
                      >
                        {mixOptions ? t("practice.mixed") : t("practice.original")}
                      </Button>
                    </div>
                  </div>

                  <div
                    className={`p-4 rounded-lg border ${
                      "bg-blue-50 border-blue-200 dark:bg-slate-900 dark:border-slate-600 dark:text-slate-100"
                    }`}
                  >
                    <h2
                      className={`text-lg font-semibold break-words w-full whitespace-pre-wrap ${
                        "text-foreground"
                      }`}
                    >
                      <SafeHtml html={current.q || ""} />
                    </h2>
                  </div>

                  <div className="space-y-4">
                    {current.opts.map((option, index) => {
                      const selected = selectedAnswer === index;
                      const label = String.fromCharCode(65 + index); // A B C D
                      // After checking: the correct option is green, a wrong pick is red.
                      const isRightOption = showAnswer && index === current.answer;
                      const isWrongPick = showAnswer && index === checkedAnswer && checkedAnswer !== current.answer;

                      return (
                        <button
                          key={index}
                          disabled={showAnswer}
                          aria-pressed={selected}
                          onClick={() =>
                            !showAnswer &&
                            setAnswers({ ...answers, [currentIndex]: index })
                          }
                          className={`
                        w-full flex items-center justify-between gap-3
                        px-5 py-4 rounded-xl border text-left
                        transition-colors
                        ${
                          isRightOption
                            ? "border-green-600 bg-green-50 dark:border-green-500 dark:bg-green-950/60"
                            : isWrongPick
                              ? "border-red-600 bg-red-50 dark:border-red-500 dark:bg-red-950/60"
                              : showAnswer
                                ? "bg-card border-border opacity-70"
                                : "bg-card border-border hover:bg-accent"
                        }
                        ${selected && !showAnswer ? "ring-2 ring-blue-500" : ""}
                        disabled:cursor-default
                      `}
                        >
                          <div className="flex items-center gap-4">
                            <div
                              className={`
                            w-9 h-9 flex items-center justify-center
                            rounded-md font-semibold text-sm
                            ${
                              "bg-secondary text-secondary-foreground"
                            }
                          `}
                            >
                              {label}
                            </div>

                            <span
                              className={`break-words w-full whitespace-pre-wrap ${
                                "text-foreground"
                              }`}
                            >
                              <SafeHtml html={option} />
                            </span>
                          </div>

                          {isRightOption ? (
                            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-green-700 text-white">
                              <Check className="size-4" aria-hidden="true" />
                              <span className="sr-only">{t("practice.correctAnswerSr")}</span>
                            </span>
                          ) : isWrongPick ? (
                            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
                              <X className="size-4" aria-hidden="true" />
                              <span className="sr-only">{t("practice.yourAnswerIncorrectSr")}</span>
                            </span>
                          ) : (
                            <div
                              className={`
                          w-5 h-5 shrink-0 rounded-full border-2
                          flex items-center justify-center
                          ${
                            selected
                              ? "border-blue-500"
                              : "border-gray-400 dark:border-slate-400"
                          }
                        `}
                            >
                              {selected && (
                                <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {selectedAnswer !== undefined && !showAnswer && (
                    <Button
                      onClick={() => setChecked({ ...checked, [currentIndex]: selectedAnswer })}
                      className="w-full bg-indigo-600 hover:bg-indigo-700"
                    >
                      {t("practice.showAnswer")}
                    </Button>
                  )}

                  {showAnswer && (
                    <>
                      <div
                        className={`p-4 rounded-lg ${
                          isCorrect
                            ? "bg-green-50 border border-green-200 dark:bg-green-900 dark:border dark:border-green-700 dark:text-green-100"
                            : "bg-red-50 border border-red-200 dark:bg-red-900 dark:border dark:border-red-700 dark:text-red-100"
                        }`}
                      >
                        <p
                          className={`font-semibold ${
                            isCorrect
                              ? "text-green-900 dark:text-green-100"
                              : "text-red-900 dark:text-red-100"
                          }`}
                        >
                          {isCorrect ? t("practice.correct") : t("practice.incorrect")}
                        </p>
                        <div
                          className={`text-sm mt-1 ${
                            "text-gray-700 dark:text-slate-200"
                          }`}
                        >
                          {t("practice.correctAnswerLabel")}{" "}
                          <span className="font-semibold">
                            <SafeHtml html={current.opts[current.answer]} />
                          </span>
                        </div>
                        {current.explanation && (
                          <div
                            className={`text-sm mt-2 italic break-words w-full whitespace-pre-wrap ${
                              "text-gray-700 dark:text-slate-200"
                            }`}
                          >
                            <strong>{t("practice.explanationLabel")}</strong>{" "}
                            <SafeHtml html={current.explanation} />
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  <div className="flex gap-3 pt-4">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setCurrentIndex(Math.max(0, currentIndex - 1));
                      }}
                      disabled={currentIndex === 0}
                      className="flex-1"
                    >
                      {t("common.previous")}
                    </Button>
                    <Button
                      onClick={() => {
                        setCurrentIndex(
                          Math.min(
                            displayQuestions.length - 1,
                            currentIndex + 1
                          )
                        );
                      }}
                      disabled={currentIndex === displayQuestions.length - 1}
                      className="flex-1 bg-blue-600 hover:bg-blue-700"
                    >
                      {t("common.next")}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        // A new pass: record it as its own attempt.
                        startRun();
                        setCurrentIndex(0);
                        setAnswers({});
                        setChecked({});
                      }}
                    >
                      {t("practice.reset")}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <div
                className={`text-center text-sm mb-4 mt-4 ${
                  "text-muted-foreground"
                }`}
              >
                {t("practice.answered", { answered: answeredCount, total: displayQuestions.length })}
                {incorrectCount > 0 && (
                  <span
                    className={`block font-semibold mt-1 ${
                      "text-red-600 dark:text-orange-400"
                    }`}
                  >
                    {t("practice.incorrectSoFar", { count: incorrectCount })}
                  </span>
                )}
              </div>

              {answeredCount === displayQuestions.length && (
                <div className="flex gap-3">
                  {!retryMode && incorrectCount > 0 && (
                    <Button
                      onClick={handleRetryIncorrect}
                      className="flex-1 bg-orange-600 hover:bg-orange-700"
                    >
                      {t("practice.retryIncorrect", { count: incorrectCount })}
                    </Button>
                  )}
                  {retryMode && (
                    <Button
                      onClick={handleExitRetry}
                      className={`flex-1 ${
                        "bg-gray-600 hover:bg-gray-700 dark:bg-slate-700 dark:hover:bg-slate-600"
                      }`}
                    >
                      {t("practice.exitRetry")}
                    </Button>
                  )}
                </div>
              )}
            </>
          )}

        </div>
      </div>
    </div>
  );
}
