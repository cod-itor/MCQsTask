"use client";

import { useEffect, useState } from "react";
import { useSubjects } from "@/lib/subject-context";
import { useT } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface ExamSetupProps {
  onStart: (duration: number, numQuestions: number) => void;
  onBack: () => void;
  darkMode: boolean;
  onOpenMobileSidebar?: () => void;
}

const DURATION_OPTIONS = [5, 10, 15, 30, 45, 60, 90, 120, 180];

export default function ExamSetup({
  onStart,
  onBack,
  darkMode,
  onOpenMobileSidebar,
}: ExamSetupProps) {
  const t = useT();
  const { activeSubjectId, activeMcqSetId, getMcqSet, subjects } = useSubjects();
  const currentSubject = subjects.find((s) => s.id === activeSubjectId);
  const currentSet = getMcqSet(activeSubjectId, activeMcqSetId);
  const totalQuestions = currentSet ? currentSet.mcqs.length : 0;

  const [duration, setDuration] = useState(30);
  const [numQuestions, setNumQuestions] = useState(
    Math.min(10, totalQuestions)
  );
  const [questionInput, setQuestionInput] = useState(
    String(Math.min(10, totalQuestions))
  );

  const [showDurationOptions, setShowDurationOptions] = useState(false);

  // The selected file can arrive after the first render (it is restored after a
  // refresh): fill in the default question count once it does.
  useEffect(() => {
    if (numQuestions === 0 || numQuestions > totalQuestions) {
      const next = Math.min(10, totalQuestions);
      setNumQuestions(next);
      setQuestionInput(String(next));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalQuestions]);

  const handleStart = () => {
    if (duration > 0 && numQuestions > 0 && numQuestions <= totalQuestions) {
      onStart(duration, numQuestions);
    }
  };

  return (
    <div
      className={`min-h-screen flex items-center justify-center p-4 pt-24 transition-colors duration-300 ${
        "bg-background"
      }`}
    >
      <div className="w-full max-w-md">
        <Card className={""}>
          <CardHeader className={"text-center"}>
            <CardTitle className={`text-3xl ${"dark:text-white"}`}>
              {t("examSetup.title")}
            </CardTitle>
            <CardDescription className={"dark:text-slate-400"}>
              {currentSubject?.name ? `${currentSubject.name} > ${currentSet?.name || t("examSetup.setFallback")}` : t("examSetup.configure")}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6 pt-6">
            {/* Subject Info */}
            <div
              className={`p-3 rounded-lg ${
                "bg-blue-50 border border-blue-200 dark:bg-slate-700 dark:border dark:border-slate-600"
              }`}
            >
              <p
                className={`text-sm ${
                  "text-foreground"
                }`}
              >
                <strong>{t("examSetup.subjectLabel")}</strong>{" "}
                {currentSubject?.name || t("examSetup.noSubject")}
              </p>
              <p
                className={`text-xs ${
                  "text-muted-foreground"
                }`}
              >
                {t("examSetup.available", { count: totalQuestions })}
              </p>
            </div>

            {/* Duration */}
            <div>
              <label
                className={`block text-sm font-semibold mb-2 ${
                  "text-foreground"
                }`}
              >
                {t("examSetup.duration")}
                <button
                  type="button"
                  onClick={() => setShowDurationOptions((v) => !v)}
                  className="ml-2 text-blue-600 font-semibold hover:underline"
                >
                  {t("examSetup.minutes", { count: duration })}
                </button>
              </label>

              {showDurationOptions && (
                <div
                  className={`mb-3 grid grid-cols-3 gap-2 rounded-lg p-3 border text-sm ${
                    "bg-white border-gray-200 dark:bg-slate-800 dark:border-slate-600"
                  }`}
                >
                  {DURATION_OPTIONS.map((time) => (
                    <button
                      key={time}
                      onClick={() => {
                        setDuration(time);
                        setShowDurationOptions(false);
                      }}
                      className={`rounded-md px-2 py-1 font-medium transition ${
                        duration === time
                          ? "bg-blue-600 text-white"
                          : "bg-gray-100 hover:bg-gray-200 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
                      }`}
                    >
                      {t("examSetup.minutesShort", { count: time })}
                    </button>
                  ))}
                </div>
              )}

              <input
                type="range"
                min="5"
                max="180"
                step="5"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />

              <div
                className={`flex justify-between text-xs mt-1 ${
                  "text-muted-foreground"
                }`}
              >
                <span>{t("examSetup.minutesShort", { count: 5 })}</span>
                <span>{t("examSetup.minutesShort", { count: 180 })}</span>
              </div>
            </div>

            {/* Number of Questions */}
            <div>
              <label
                className={`block text-sm font-semibold mb-2 ${
                  "text-foreground"
                }`}
              >
                {t("examSetup.numQuestions")}
              </label>

              <div className="flex items-center gap-3 mb-3">
                <input
                  type="number"
                  min={1}
                  max={totalQuestions}
                  value={questionInput}
                  onChange={(e) => {
                    setQuestionInput(e.target.value);
                  }}
                  onBlur={() => {
                    let value = Number(questionInput);

                    if (!questionInput || Number.isNaN(value) || value < 1) {
                      value = 1;
                    } else if (value > totalQuestions) {
                      value = totalQuestions;
                    }

                    setNumQuestions(value);
                    setQuestionInput(String(value));
                  }}
                  className={`w-24 rounded-md border px-3 py-1.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    "bg-white border-gray-300 text-gray-900 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-100"
                  }`}
                />

                <span
                  className={`text-sm ${
                    "text-muted-foreground"
                  }`}
                >
                  {t("examSetup.ofTotal", { total: totalQuestions })}
                </span>
              </div>
            </div>

            {/* Info */}
            <div
              className={`p-4 rounded-lg border text-sm ${
                "bg-blue-50 border-blue-200 text-gray-700 dark:bg-slate-900 dark:border-slate-600 dark:text-slate-100"
              }`}
            >
              <p>
                <strong>{t("examSetup.timePerQuestion")}</strong>{" "}
                {t("examSetup.seconds", { count: Math.round((duration * 60) / numQuestions) })}
              </p>
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={onBack}
                className={`flex-1 ${
                  ""
                }`}
              >
                {t("common.back")}
              </Button>

              {onOpenMobileSidebar && (
                <Button
                  variant="outline"
                  onClick={onOpenMobileSidebar}
                  className={
                    ""
                  }
                >
                  {t("examSetup.menu")}
                </Button>
              )}

              <Button
                onClick={handleStart}
                disabled={!activeSubjectId || totalQuestions === 0}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                {t("examSetup.start")}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
