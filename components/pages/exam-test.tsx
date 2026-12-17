"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SafeHtml } from "@/components/safe-html";
import type { ExamState } from "@/lib/types";
import { getAnswerIndexForKey } from "@/lib/exam-keys";
import { useT } from "@/lib/i18n/client";

interface ExamTestProps {
  state: ExamState;
  /** Updates the exam from its latest value, so quick updates never overwrite each other. */
  setState: (update: (prev: ExamState) => ExamState) => void;
  onComplete: () => void;
  /** Leaves the exam without showing results. */
  onExit: () => void;
  onOpenMobileSidebar?: () => void;
  darkMode?: boolean;
}

export default function ExamTest({
  state,
  setState,
  onComplete,
  onExit,
  onOpenMobileSidebar,
  darkMode = false,
}: ExamTestProps) {
  const t = useT();
  const [showTimeWarning, setShowTimeWarning] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const hasCompletedRef = useRef(false);

  // Get shuffled options from state (already created in exam setup)
  const shuffledOptions = state.shuffledOptions || {};

  // Hide navbar during exam
  useEffect(() => {
    document.body.classList.add("exam-mode");
    document.documentElement.classList.add("exam-mode");
    window.scrollTo(0, 0);

    return () => {
      document.body.classList.remove("exam-mode");
      document.documentElement.classList.remove("exam-mode");
    };
  }, []);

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

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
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

  const handleSkip = () => {
    handleNext();
  };

  const handleSubmit = () => {
    if (hasCompletedRef.current) return;
    hasCompletedRef.current = true;
    sessionStorage.setItem("examState", JSON.stringify(state));
    localStorage.removeItem("examState");
    onComplete();
  };

  // Confirmed in the "Leave Exam?" dialog: leave without results.
  const handleExitExam = () => {
    hasCompletedRef.current = true;
    localStorage.removeItem("examState");
    setShowExitConfirm(false);
    onExit();
  };

  if (!current) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center ${
          "bg-background"
        }`}
      >
        <p className={"text-foreground"}>
          {t("exam.loading")}
        </p>
      </div>
    );
  }

  return (
    <div
      className={`fixed inset-0 z-40 overflow-y-auto transition-colors duration-300 ${
        "bg-background"
      }`}
    >
      <div className="p-4 py-8">
        <div className="max-w-4xl mx-auto">
          {showTimeWarning && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
              <Card className={""}>
                <CardContent className="pt-6">
                  <div className="text-center">
                    <h3
                      className={`text-2xl font-bold mb-4 ${
                        "text-orange-600 dark:text-orange-400"
                      }`}
                    >
                      {t("exam.timeWarningTitle")}
                    </h3>
                    <p
                      className={
                        "text-gray-700 mb-6 dark:text-slate-100 dark:mb-6"
                      }
                    >
                      {t("exam.timeWarningBody")}
                    </p>
                    <Button
                      onClick={() => setShowTimeWarning(false)}
                      className="w-full bg-orange-600 hover:bg-orange-700"
                    >
                      {t("exam.continueExam")}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {showExitConfirm && (
            <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-50">
              <Card className={""}>
                <CardContent className="pt-6">
                  <div className="text-center">
                    <h3
                      className={`text-2xl font-bold mb-4 ${
                        "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {t("exam.leaveTitle")}
                    </h3>
                    <p
                      className={
                        "text-gray-700 mb-6 dark:text-slate-100 dark:mb-6"
                      }
                    >
                      {t("exam.leaveBody")}
                    </p>
                    <div className="flex gap-3">
                      <Button
                        variant="outline"
                        onClick={() => setShowExitConfirm(false)}
                        className={`flex-1 ${
                          ""
                        }`}
                      >
                        {t("common.continue")}
                      </Button>
                      <Button
                        onClick={handleExitExam}
                        className="flex-1 bg-red-600 hover:bg-red-700"
                      >
                        {t("exam.leave")}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Header */}
          <div className="flex justify-between items-center mb-6 flex-wrap gap-2">
            <h1
              className={`text-2xl font-bold ${
                "text-foreground"
              }`}
            >
              {t("exam.inProgress")}
            </h1>
            <div className="flex items-center gap-2 flex-wrap">
              <div
                className={`text-3xl font-bold font-mono ${
                  state.timeRemaining <= 300
                    ? "text-red-600"
                    : "text-foreground"
                }`}
              >
                {String(minutes).padStart(2, "0")}:
                {String(seconds).padStart(2, "0")}
              </div>
              <Button
                variant="outline"
                onClick={() => setShowExitConfirm(true)}
                className="text-red-600"
              >
                {t("exam.exit")}
              </Button>
            </div>
          </div>

          {/* Question Navigation Bar */}
          <Card
            className={"mb-6"}
          >
            <CardContent className="pt-4 pb-2">
              <div className="flex gap-2 flex-wrap">
                {state.questions.map((_, index) => (
                  <button
                    key={index}
                    onClick={() =>
                      setState((prev) => ({ ...prev, currentQuestion: index }))
                    }
                    aria-label={t(
                      state.answers[index] !== undefined ? "exam.questionNavAnswered" : "exam.questionNav",
                      { number: index + 1 }
                    )}
                    aria-current={index === state.currentQuestion ? "step" : undefined}
                    className={`w-10 h-10 rounded text-sm font-semibold transition-colors ${
                      index === state.currentQuestion
                        ? "bg-blue-600 text-white"
                        : state.answers[index] !== undefined
                        ? "bg-green-100 text-green-800 border-2 border-green-300 dark:bg-green-900 dark:text-green-100 dark:border-2 dark:border-green-700"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Question Card */}
          <Card
            className={"mb-6"}
          >
            <CardContent className="pt-6 space-y-4">
              <div className="flex justify-between items-start">
                <h2
                  className={`text-lg font-semibold flex-1 ${
                    "text-foreground"
                  }`}
                >
                  <SafeHtml html={current.q} />
                </h2>
                <span
                  className={`ml-4 text-sm font-semibold ${
                    "text-muted-foreground"
                  }`}
                >
                  {t("exam.counter", {
                    current: state.currentQuestion + 1,
                    total: state.questions.length,
                  })}
                </span>
              </div>

              <div className="space-y-3">
                {shuffledOptions[state.currentQuestion]?.shuffled.map(
                  (option, displayIndex) => {
                    const originalIndex =
                      shuffledOptions[state.currentQuestion].mapping[
                        displayIndex
                      ];
                    const letterLabel = String.fromCharCode(65 + displayIndex);
                    return (
                      <button
                        key={displayIndex}
                        onClick={() => handleAnswer(originalIndex)}
                        className={`w-full p-4 text-left border-2 rounded-lg transition-colors ${
                          selectedAnswer === originalIndex
                            ? `border-blue-500 ${
                                "bg-blue-50 dark:bg-slate-700"
                              }`
                            : `${
                                "bg-card border-border hover:bg-accent"
                              }`
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={`flex-shrink-0 text-sm font-semibold px-2.5 py-1 rounded mt-0.5 ${
                              "bg-secondary text-muted-foreground"
                            }`}
                          >
                            {letterLabel}
                          </span>
                          <span
                            className={`flex-1 break-words ${
                              "text-foreground"
                            }`}
                          >
                            <SafeHtml html={option} />
                          </span>
                          <div
                            className={`flex-shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center mt-0.5 ${
                              selectedAnswer === originalIndex
                                ? "bg-blue-500 border-blue-500"
                                : "border-gray-300 dark:border-slate-500"
                            }`}
                          >
                            {selectedAnswer === originalIndex && (
                              <span className="text-white text-sm">✓</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  }
                )}
              </div>

              {/* Navigation Controls */}
              <div className="flex gap-3 pt-4 border-t border-slate-600">
                <Button
                  variant="outline"
                  onClick={handlePrevious}
                  disabled={state.currentQuestion === 0}
                  className={`flex-1 ${
                    ""
                  }`}
                >
                  {t("common.previous")}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleSkip}
                  className={`flex-1 ${
                    ""
                  }`}
                >
                  {t("exam.skip")}
                </Button>
                <Button
                  onClick={handleNext}
                  disabled={
                    state.currentQuestion === state.questions.length - 1
                  }
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                >
                  {t("common.next")}
                </Button>
                {state.currentQuestion === state.questions.length - 1 && (
                  <Button
                    onClick={handleSubmit}
                    className="flex-1 bg-green-600 hover:bg-green-700"
                  >
                    {t("exam.submit")}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <div
            className={`text-center text-sm ${
              "text-muted-foreground"
            }`}
          >
            {t("exam.answered", {
              answered: Object.keys(state.answers).length,
              total: state.questions.length,
            })}
            <p
              className={`text-xs mt-2 ${
                "text-gray-500 dark:text-slate-500"
              }`}
            >
              {t("exam.keyboardHint")}
            </p>
            <p
              className={`text-md ${
                "text-gray-500 dark:text-slate-500"
              }`}
            >
              {" "}
              {t("exam.goodLuck")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
