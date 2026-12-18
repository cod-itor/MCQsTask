"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useSubjects } from "@/lib/subject-context";
import ExamSetup from "@/components/pages/exam-setup";
import ExamTest from "@/components/pages/exam-test";
import type { ExamState } from "@/lib/types";
import { useDarkMode } from "@/lib/dark-mode-context";
import { mixOptionOrder, shuffleArray } from "@/lib/shuffle";

export default function ExamPage() {
  const router = useRouter();
  const { getMcqSet, activeSubjectId, activeMcqSetId } = useSubjects();
  const [examState, setExamState] = useState<ExamState | null>(null);
  const [showSetup, setShowSetup] = useState(true);
  const { darkMode } = useDarkMode();

  const handleStartExam = (duration: number, numQuestions: number) => {
    const currentSet = getMcqSet(activeSubjectId, activeMcqSetId);
    const allMcqs = currentSet ? currentSet.mcqs : [];

    // Shuffle and select questions
    const shuffledMcqs = shuffleArray(allMcqs);
    const selectedMcqs = shuffledMcqs.slice(0, numQuestions);

    // Create shuffled options for each question
    const shuffledOptions: {
      [key: number]: { shuffled: string[]; mapping: number[] };
    } = {};

    selectedMcqs.forEach((question, qIndex) => {
      // "All of the above"-type options keep their place.
      const shuffledIndices = mixOptionOrder(question.opts);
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

  if (showSetup) {
    return <ExamSetup onStart={handleStartExam} onBack={handleBack} darkMode={darkMode} />;
  }

  if (examState) {
    return (
      <ExamTest
        state={examState}
        setState={updateExamState}
        onComplete={handleExamComplete}
        onExit={handleExitExam}
        darkMode={darkMode}
      />
    );
  }

  return null;
}
