"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ExamState } from "@/lib/types";
import { SafeHtml } from "@/components/safe-html";
import { useT } from "@/lib/i18n/client";

interface ResultsProps {
  state: ExamState;
  onRestart: () => void;
  darkMode: boolean;
  onOpenMobileSidebar?: () => void;
}

export default function Results({
  state,
  onRestart,
  darkMode,
  onOpenMobileSidebar,
}: ResultsProps) {
  const t = useT();
  const [reviewing, setReviewing] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [filter, setFilter] = useState<"all" | "correct" | "incorrect">("all");

  const correct = state.questions.filter(
    (q, i) => state.answers[i] === q.answer
  ).length;
  const incorrect = state.questions.length - correct;
  const percentage =
    state.questions.length > 0 ? Math.round((correct / state.questions.length) * 100) : 0;

  const filteredQuestions = state.questions
    .map((q, idx) => ({ q, idx }))
    .filter(({ q, idx }) => {
      if (filter === "all") return true;
      if (filter === "correct") return state.answers[idx] === q.answer;
      if (filter === "incorrect") return state.answers[idx] !== q.answer;
      return true;
    });

  const mappedIndex = filteredQuestions[reviewIndex]?.idx ?? 0;
  const current = state.questions[mappedIndex];
  const userAnswer = state.answers[mappedIndex];
  const isCorrect = current ? userAnswer === current.answer : false;

  const handleExport = () => {
    const exportData = {
      score: correct,
      total: state.questions.length,
      percentage: percentage,
      date: new Date().toLocaleString(),
      answers: state.questions.map((q, idx) => ({
        question: q.q,
        // Each question's own answer (null when it wasn't answered).
        yourAnswer: state.answers[idx] !== undefined ? q.opts[state.answers[idx]] : null,
        correctAnswer: q.opts[q.answer],
        correct: state.answers[idx] === q.answer,
      })),
    };
    const json = JSON.stringify(exportData, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `exam-results-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className={`min-h-screen px-4 pt-24 pb-8 md:pt-28 transition-colors duration-300 ${
        "bg-background"
      }`}
    >
      <div className="max-w-2xl mx-auto">
        {!reviewing ? (
          <>
            <Card
              className={`mb-6 border-2 ${
                "border-blue-200 dark:bg-slate-800 dark:border-slate-600"
              }`}
            >
              <CardHeader
                className={`text-center 
                }`}
              >
                <CardTitle
                  className={`text-4xl ${
                    "text-foreground"
                  }`}
                >
                  {t("results.title")}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-8 pb-8">
                <div className="grid grid-cols-3 gap-4 mb-8">
                  <div
                    className={`text-center p-4 rounded-lg border ${
                      "bg-green-50 border-green-200 dark:bg-green-900 dark:border-green-700 dark:text-green-100"
                    }`}
                  >
                    <div
                      className={`text-3xl font-bold ${
                        "text-green-600 dark:text-green-300"
                      }`}
                    >
                      {correct}
                    </div>
                    <div
                      className={`text-sm mt-1 ${
                        "text-green-800 dark:text-green-200"
                      }`}
                    >
                      {t("results.correct")}
                    </div>
                  </div>
                  <div
                    className={`text-center p-4 rounded-lg border ${
                      "bg-red-50 border-red-200 dark:bg-red-900 dark:border-red-700 dark:text-red-100"
                    }`}
                  >
                    <div
                      className={`text-3xl font-bold ${
                        "text-red-600 dark:text-red-300"
                      }`}
                    >
                      {incorrect}
                    </div>
                    <div
                      className={`text-sm mt-1 ${
                        "text-red-800 dark:text-red-200"
                      }`}
                    >
                      {t("results.incorrect")}
                    </div>
                  </div>
                  <div
                    className={`text-center p-4 rounded-lg border ${
                      "bg-blue-50 border-blue-200 dark:bg-blue-900 dark:border-blue-700 dark:text-blue-100"
                    }`}
                  >
                    <div
                      className={`text-3xl font-bold ${
                        "text-blue-600 dark:text-blue-300"
                      }`}
                    >
                      {percentage}%
                    </div>
                    <div
                      className={`text-sm mt-1 ${
                        "text-blue-800 dark:text-blue-200"
                      }`}
                    >
                      {t("results.score")}
                    </div>
                  </div>
                </div>

                <div
                  className={`w-full rounded-full h-4 mb-4 ${
                    "bg-gray-200 dark:bg-slate-700"
                  }`}
                >
                  <div
                    className={`h-4 rounded-full ${
                      percentage >= 70
                        ? "bg-green-500"
                        : percentage >= 50
                        ? "bg-yellow-500"
                        : "bg-red-500"
                    }`}
                    style={{ width: `${percentage}%` }}
                  />
                </div>

                <p
                  className={`text-center font-semibold mb-6 ${
                    "text-gray-700 dark:text-slate-100"
                  }`}
                >
                  {t("results.summary", { correct, total: state.questions.length })}
                </p>

                <div className="space-y-3">
                  <Button
                    onClick={() => {
                      setReviewing(true);
                      setReviewIndex(0);
                      setFilter("all");
                    }}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    {t("results.reviewAnswers")}
                  </Button>
                  <Button
                    onClick={handleExport}
                    className="w-full bg-purple-600 hover:bg-purple-700 text-white"
                  >
                    {t("results.export")}
                  </Button>
                  {onOpenMobileSidebar && (
                    <Button
                      variant="outline"
                      onClick={onOpenMobileSidebar}
                      className={`w-full ${
                        ""
                      }`}
                    >
                      {t("results.changeSubject")}
                    </Button>
                  )}
                  <Button
                    onClick={onRestart}
                    className="w-full bg-green-600 hover:bg-green-700 text-white"
                  >
                    {t("results.backToDashboard")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </>
        ) : (
          <>
            <div className="flex justify-between items-center mb-6 flex-wrap gap-2">
              <h1
                className={`text-2xl font-bold ${
                  "text-foreground"
                }`}
              >
                {t("results.reviewAnswers")}
              </h1>
              <div className="flex gap-2">
                {onOpenMobileSidebar && (
                  <Button
                    variant="outline"
                    onClick={onOpenMobileSidebar}
                    className="md:hidden bg-transparent"
                  >
                    {t("results.menu")}
                  </Button>
                )}
                <Button variant="outline" onClick={() => setReviewing(false)}>
                  {t("common.back")}
                </Button>
              </div>
            </div>

            <div className="flex gap-2 mb-6 flex-wrap">
              <Button
                variant={filter === "all" ? "default" : "outline"}
                onClick={() => {
                  setFilter("all");
                  setReviewIndex(0);
                }}
                className={
                  filter === "all"
                    ? "bg-blue-600"
                    : ""
                }
              >
                {t("results.filterAll", { count: state.questions.length })}
              </Button>
              <Button
                variant={filter === "correct" ? "default" : "outline"}
                onClick={() => {
                  setFilter("correct");
                  setReviewIndex(0);
                }}
                className={
                  filter === "correct"
                    ? "bg-green-600"
                    : ""
                }
              >
                {t("results.filterCorrect", { count: correct })}
              </Button>
              <Button
                variant={filter === "incorrect" ? "default" : "outline"}
                onClick={() => {
                  setFilter("incorrect");
                  setReviewIndex(0);
                }}
                className={
                  filter === "incorrect"
                    ? "bg-red-600"
                    : ""
                }
              >
                {t("results.filterIncorrect", { count: incorrect })}
              </Button>
            </div>

            {filteredQuestions.length === 0 || !current ? (
              <Card
                className={
                  "mb-6"
                }
              >
                <CardContent
                  className={`py-10 text-center ${
                    "text-gray-600 dark:text-slate-300"
                  }`}
                >
                  {t("results.noMatch")}
                </CardContent>
              </Card>
            ) : (
            <Card
              className={
                "mb-6"
              }
            >
              <CardContent className="pt-6 space-y-4">
                <div className="flex justify-between items-center">
                  <h2
                    className={`text-lg font-semibold ${
                      "text-foreground"
                    }`}
                  >
                    <SafeHtml html={current.q} />
                  </h2>
                  <span
                    className={`text-sm font-semibold ${
                      "text-muted-foreground"
                    }`}
                  >
                    {t("exam.counter", {
                      current: reviewIndex + 1,
                      total: filteredQuestions.length,
                    })}
                  </span>
                </div>

                <div className="space-y-3">
                  {current.opts.map((option, index) => {
                    const isCorrectOption = index === current.answer;
                    const isUserAnswer = index === userAnswer;

                    let bgColor = "bg-white border-gray-300 dark:bg-slate-700 dark:border-slate-600";
                    if (isCorrectOption) {
                      bgColor = "bg-green-50 border-green-500 dark:bg-green-900 dark:border-green-700";
                    } else if (isUserAnswer && !isCorrect) {
                      bgColor = "bg-red-50 border-red-500 dark:bg-red-900 dark:border-red-700";
                    }

                    return (
                      <div
                        key={index}
                        className={`w-full p-4 text-left border-2 rounded-lg ${bgColor}`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={
                              "text-foreground"
                            }
                          >
                            <SafeHtml html={option} />
                          </span>
                          {isCorrectOption && (
                            <span
                              className={
                                "text-green-600 font-semibold dark:text-green-300 dark:font-semibold"
                              }
                            >
                              {t("results.correct")}
                            </span>
                          )}
                          {isUserAnswer && !isCorrect && (
                            <span
                              className={
                                "text-red-600 font-semibold dark:text-red-300 dark:font-semibold"
                              }
                            >
                              {t("results.yourAnswerTag")}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {current.explanation && (
                  <div
                    className={`p-4 rounded ${
                      "bg-blue-50 border border-blue-200 dark:bg-blue-900 dark:border dark:border-blue-700 dark:text-blue-100"
                    }`}
                  >
                    <p
                      className={`text-sm ${
                        "text-blue-900 dark:text-blue-100"
                      }`}
                    >
                      <strong>{t("results.explanationLabel")}</strong> {current.explanation}
                    </p>
                  </div>
                )}

                {userAnswer !== undefined && !isCorrect && (
                  <div
                    className={`p-4 rounded ${
                      "bg-yellow-50 border border-yellow-200 dark:bg-yellow-900 dark:border dark:border-yellow-700 dark:text-yellow-100"
                    }`}
                  >
                    <p
                      className={`text-sm ${
                        "text-yellow-900 dark:text-yellow-100"
                      }`}
                    >
                      <strong>{t("results.yourAnswerLabel")}</strong>{" "}
                      {userAnswer !== undefined ? (
                        <SafeHtml html={current.opts[userAnswer]} />
                      ) : (
                        t("results.notAnswered")
                      )}
                    </p>
                    <p
                      className={`text-sm mt-1 ${
                        "text-yellow-900 dark:text-yellow-100"
                      }`}
                    >
                      <strong>{t("results.correctAnswerLabel")}</strong>{" "}
                      <SafeHtml html={current.opts[current.answer]} />
                    </p>
                  </div>
                )}

                <div className="flex gap-3 pt-4">
                  <Button
                    variant="outline"
                    onClick={() => setReviewIndex(Math.max(0, reviewIndex - 1))}
                    disabled={reviewIndex === 0}
                    className="flex-1"
                  >
                    {t("common.previous")}
                  </Button>
                  <Button
                    onClick={() =>
                      setReviewIndex(
                        Math.min(filteredQuestions.length - 1, reviewIndex + 1)
                      )
                    }
                    disabled={reviewIndex === filteredQuestions.length - 1}
                    className="flex-1 bg-blue-600 hover:bg-blue-700"
                  >
                    {t("common.next")}
                  </Button>
                </div>
              </CardContent>
            </Card>
            )}

            <Button
              onClick={() => setReviewing(false)}
              className="w-full bg-green-600 hover:bg-green-700"
            >
              {t("results.backToResults")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
