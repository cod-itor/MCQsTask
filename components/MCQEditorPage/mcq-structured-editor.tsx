"use client";

import { useState, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { QuestionEditor } from "./question-editor";
import { CheckCircle2, Pencil, SearchX, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { MCQ } from "@/lib/types";

interface MCQStructuredEditorProps {
  mcqs: MCQ[];
  onChange: (mcqs: MCQ[]) => void;
  darkMode: boolean;
  displayedMcqs?: MCQ[];
}

export function MCQStructuredEditor({
  mcqs,
  onChange,
  darkMode,
  displayedMcqs,
}: MCQStructuredEditorProps) {
  const t = useT();
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [editingMcqIndex, setEditingMcqIndex] = useState<number | null>(null);

  const mcqsToDisplay = displayedMcqs || mcqs;

  // Position of each question in the whole file, so numbers stay the same while searching.
  const numberById = useMemo(() => {
    const map = new Map<string, number>();
    mcqs.forEach((m, i) => map.set(m.id, i + 1));
    return map;
  }, [mcqs]);

  const handleEditorSave = useCallback(
    (updatedMcq: MCQ) => {
      if (editingMcqIndex === null) return;

      const actualIndex = mcqs.findIndex(
        (m) => m.id === mcqsToDisplay[editingMcqIndex].id
      );
      if (actualIndex === -1) return;

      const updated = [...mcqs];
      updated[actualIndex] = updatedMcq;
      onChange(updated);
      setEditingMcqIndex(null);
    },
    [editingMcqIndex, mcqs, mcqsToDisplay, onChange]
  );

  const removeMCQ = useCallback(
    (index: number) => {
      const actualIndex = mcqs.findIndex(
        (m) => m.id === mcqsToDisplay[index].id
      );
      if (actualIndex === -1) return;

      const updated = mcqs.filter((_, i) => i !== actualIndex);
      onChange(updated);
      if (expandedIndex === index) {
        setExpandedIndex(null);
      }
    },
    [mcqs, mcqsToDisplay, onChange, expandedIndex]
  );

  // Navigation handlers
  const handleNext = useCallback(() => {
    if (
      editingMcqIndex !== null &&
      editingMcqIndex < mcqsToDisplay.length - 1
    ) {
      const newIndex = editingMcqIndex + 1;
      setEditingMcqIndex(newIndex);
      setExpandedIndex(newIndex);
    }
  }, [editingMcqIndex, mcqsToDisplay.length]);

  const handlePrevious = useCallback(() => {
    if (editingMcqIndex !== null && editingMcqIndex > 0) {
      const newIndex = editingMcqIndex - 1;
      setEditingMcqIndex(newIndex);
      setExpandedIndex(newIndex);
    }
  }, [editingMcqIndex]);

  const handleJumpTo = useCallback(
    (questionNumber: number) => {
      // questionNumber is 1-based (what user sees), convert to 0-based index
      const newIndex = questionNumber - 1;

      if (newIndex >= 0 && newIndex < mcqsToDisplay.length) {
        // The editor is keyed by question id + index, so it remounts with the new question.
        setEditingMcqIndex(newIndex);
        setExpandedIndex(newIndex);
      }
    },
    [mcqsToDisplay]
  );

  if (editingMcqIndex !== null && expandedIndex === editingMcqIndex) {
    const mcqToEdit = mcqsToDisplay[editingMcqIndex];

    return (
      <div className="space-y-4">
        <QuestionEditor
          key={`${mcqToEdit.id}-${editingMcqIndex}`}
          mode="edit"
          initialData={mcqToEdit}
          onSave={handleEditorSave}
          onCancel={() => setEditingMcqIndex(null)}
          darkMode={darkMode}
          questionNumber={editingMcqIndex + 1}
          totalQuestions={mcqsToDisplay.length}
          onNext={handleNext}
          onPrevious={handlePrevious}
          onJumpTo={handleJumpTo}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {mcqsToDisplay.length > 0 && (
        <ol className="space-y-3">
          {mcqsToDisplay.map((mcq, displayIndex) => {
            const number = numberById.get(mcq.id) ?? displayIndex + 1;
            const selected = expandedIndex === displayIndex;
            return (
              <li
                key={`mcq-${mcq.id || displayIndex}`}
                className={cn(
                  "group flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-3 shadow-xs transition-colors duration-150 sm:p-4",
                  selected
                    ? "border-blue-500/60 ring-1 ring-blue-500/30"
                    : "hover:border-foreground/20"
                )}
                onClick={() =>
                  setExpandedIndex(
                    expandedIndex === displayIndex ? null : displayIndex
                  )
                }
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-xs font-semibold text-blue-700 tabular-nums dark:text-blue-300"
                >
                  {number}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-3 font-medium break-words text-foreground">
                    <span className="sr-only">{t("mcqEditor.srQuestionNumber", { number })}</span>
                    {mcq.q || t("mcqEditor.untitledQuestion")}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <span className="inline-flex items-center rounded-md border px-2 py-0.5 text-muted-foreground">
                      {t("mcqEditor.optionCount", { count: mcq.opts.length })}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-success/10 px-2 py-0.5 font-medium text-success">
                      <CheckCircle2 className="size-3" aria-hidden="true" />
                      {t("mcqEditor.answerLabel", { label: String.fromCharCode(65 + mcq.answer) })}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedIndex(displayIndex);
                      setEditingMcqIndex(displayIndex);
                    }}
                    aria-label={t("mcqEditor.editQuestion", { number })}
                    className="size-11 px-0 text-blue-700 hover:bg-blue-500/10 hover:text-blue-800 sm:w-auto sm:px-3 md:h-9 dark:text-blue-300 dark:hover:text-blue-200"
                  >
                    <Pencil aria-hidden="true" />
                    <span className="hidden sm:inline">{t("common.edit")}</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeMCQ(displayIndex);
                    }}
                    aria-label={t("mcqEditor.removeQuestionNumber", { number })}
                    title={t("mcqEditor.removeQuestion")}
                    className="size-11 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {mcqsToDisplay.length === 0 && (
        <div className="flex flex-col items-center rounded-xl border border-dashed bg-card px-6 py-10 text-center">
          <SearchX className="mb-3 size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">
            {mcqs.length > 0 ? t("mcqEditor.noMatchTitle") : t("mcqEditor.emptyTitle")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {mcqs.length > 0
              ? t("mcqEditor.noMatchBody")
              : t("mcqEditor.emptyListBody")}
          </p>
        </div>
      )}
    </div>
  );
}
