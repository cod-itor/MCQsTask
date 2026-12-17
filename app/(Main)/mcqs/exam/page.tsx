"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSubjects } from "@/lib/subject-context";
import ExamSetup from "@/components/pages/exam-setup";
import ExamTest from "@/components/pages/exam-test";
import type { ExamState } from "@/lib/types";
import { useDarkMode } from "@/lib/dark-mode-context";
import { shuffleArray } from "@/lib/shuffle";
import { useAttemptSaver } from "@/lib/progress/use-attempt-saver";
import { resultsWithUniqueIds } from "@/lib/question-keys"

export default function ExamPage() {
  const router = useRouter();
  const { getMcqSet, activeSubjectId, activeMcqSetId } = useSubjects();
  const [examState, setExamState] = useState<ExamState | null>(null);
  const [showSetup, setShowSetup] = useState(true);
  const { darkMode } = useDarkMode();
  const saveAttempt = useAttemptSaver();
  // The set the exam was started from, and whether its attempt was saved.
  const examSetIdRef = useRef<string | null>(null);
  const attemptSavedRef = useRef(false);

  const handleStartExam = (duration: number, numQuestions: number) => {
    const currentSet = getMcqSet(activeSubjectId, activeMcqSetId);
    const allMcqs = currentSet ? currentSet.mcqs : [];
    examSetIdRef.current = currentSet?.id ?? null;
    attemptSavedRef.current = false;

    // Shuffle and select questions
    const shuffledMcqs = shuffleArray(allMcqs);
    const selectedMcqs = shuffledMcqs.slice(0, numQuestions);

    // Create shuffled options for each question
    const shuffledOptions: {
      [key: number]: { shuffled: string[]; mapping: number[] };
    } = {};

    selectedMcqs.forEach((question, qIndex) => {
      const indices = question.opts.map((_, i) => i);
      const shuffledIndices = shuffleArray(indices);
      shuffledOptions[qIndex] = {
        shuffled: shuffledIndices.map((i) => question.opts[i]),
        mapping: shuffledIndices,
      };
    });

    const newExamState: ExamState = {
      questions: selectedMcqs,
      currentQuestion: 0,
      answers: {},
      timeRemaining: duration * 60,
      isActive: true,
      sessionId: `exam-${Date.now()}`,
      startTime: Date.now(),
      questionStartTimes: {},
      shuffledOptions, // Include shuffled options from the start
    };

    setExamState(newExamState);
    sessionStorage.setItem("examState", JSON.stringify(newExamState));
    setShowSetup(false);
  };

  // Functional updates keep the timer and answer clicks from overwriting each other.
  const updateExamState = useCallback(
    (update: (prev: ExamState) => ExamState) =>
      setExamState((prev) => (prev ? update(prev) : prev)),
    []
  );

  const handleExamComplete = () => {
    if (examState) {
      sessionStorage.setItem("examState", JSON.stringify(examState));
      // Save to Progress in the background (never blocks the results page).
      if (!attemptSavedRef.current && examSetIdRef.current) {
        attemptSavedRef.current = true;
        const results = examState.questions.map((q, i) => ({
          questionId: q.id,
          correct: examState.answers[i] === q.answer,
        }));
        saveAttempt({
          practiceSetId: examSetIdRef.current,
          mode: "exam",
          score: results.filter((r) => r.correct).length,
          total: results.length,
          durationMs: Math.max(0, Date.now() - examState.startTime),
          // Per-question results only where the id names exactly one question
          // (older sets can have missing or repeated ids).
          results: resultsWithUniqueIds(results, examState.questions),
        });
      }
    }
    router.push("/mcqs/results");
  };

  // Leaving the exam from the "Leave Exam?" dialog: back to the dashboard, no results.
  const handleExitExam = () => {
    setExamState(null);
    router.push("/mcqs");
  };

  const handleBack = () => {
    if (showSetup) {
      router.back();
    } else {
      setShowSetup(true);
      setExamState(null);
    }
  };

  const handleOpenMobileSidebar = () => {
    // Mobile sidebar is handled by parent layout
  };

  if (showSetup) {
    return (
      <ExamSetup
        onStart={handleStartExam}
        onBack={handleBack}
        darkMode={darkMode}
        onOpenMobileSidebar={handleOpenMobileSidebar}
      />
    );
  }

  if (examState) {
    return (
      <ExamTest
        state={examState}
        setState={updateExamState}
        onComplete={handleExamComplete}
        onExit={handleExitExam}
        onOpenMobileSidebar={handleOpenMobileSidebar}
        darkMode={darkMode}
      />
    );
  }

  return null;
}
