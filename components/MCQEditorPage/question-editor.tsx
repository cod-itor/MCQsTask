"use client";

import { useState, useCallback, useEffect, useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormAlert } from "@/components/auth/form-alert";
import { X, Plus, ChevronLeft, ChevronRight, Check, Pencil, PlusCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MCQ } from "@/lib/types";
import { useT } from "@/lib/i18n/client";

// Convert index to letter (0 -> A, 1 -> B, etc.)
const indexToLetter = (index: number): string => {
  return String.fromCharCode(65 + index);
};

interface QuestionEditorProps {
  mode: "add" | "edit";
  initialData?: MCQ;
  /** May return a promise (e.g. saving to the server): the button shows "Saving…" until it settles. */
  onSave: (mcq: MCQ) => void | Promise<unknown>;
  onCancel: () => void;
  darkMode: boolean;
  questionNumber?: number;
  totalQuestions?: number;
  onNext?: () => void;
  onPrevious?: () => void;
  onJumpTo?: (questionNumber: number) => void;
}

interface QuestionNavigatorProps {
  questionNumber: number;
  totalQuestions: number;
  onPrevious?: () => void;
  onNext?: () => void;
  onJumpTo: (questionNumber: number) => void;
  darkMode: boolean;
}

function QuestionNavigator({
  questionNumber,
  totalQuestions,
  onPrevious,
  onNext,
  onJumpTo,
}: QuestionNavigatorProps) {
  const t = useT();
  const [inputValue, setInputValue] = useState(questionNumber.toString());
  const [error, setError] = useState("");

  useEffect(() => {
    setInputValue(questionNumber.toString());
    setError("");
  }, [questionNumber]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    // Allow only numbers
    if (value === "" || /^\d+$/.test(value)) {
      setInputValue(value);
      setError("");
    }
  };

  const handleInputBlur = () => {
    if (inputValue === "") {
      setInputValue(questionNumber.toString());
      return;
    }

    const num = parseInt(inputValue, 10);

    if (isNaN(num) || num < 1) {
      setError(t("mcqEditor.minIsOne"));
      setInputValue(questionNumber.toString());
      setTimeout(() => setError(""), 2000);
      return;
    }

    if (num > totalQuestions) {
      setError(t("mcqEditor.maxIs", { max: totalQuestions }));
      setInputValue(questionNumber.toString());
      setTimeout(() => setError(""), 2000);
      return;
    }

    if (num !== questionNumber) {
      onJumpTo(num);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.currentTarget.blur();
    }
  };

  return (
    <nav aria-label={t("mcqEditor.questionNavigation")} className="flex flex-col items-center gap-2">
      <div className="flex items-center justify-center gap-2">
        <Button
          variant="outline"
          size="icon"
          onClick={onPrevious}
          disabled={!onPrevious || questionNumber === 1}
          aria-label={t("mcqEditor.previousQuestion")}
          className="size-11 md:size-9"
        >
          <ChevronLeft aria-hidden="true" />
        </Button>

        <div className="flex items-center gap-2">
          <Input
            type="text"
            inputMode="numeric"
            aria-label={t("mcqEditor.goToQuestion", { total: totalQuestions })}
            value={inputValue}
            onChange={handleInputChange}
            onBlur={handleInputBlur}
            onKeyDown={handleKeyDown}
            className="h-11 w-16 text-center text-base font-medium tabular-nums md:h-9 md:text-sm"
          />
          <span className="text-sm font-medium text-muted-foreground tabular-nums">
            {t("mcqEditor.ofTotal", { total: totalQuestions })}
          </span>
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={onNext}
          disabled={!onNext || questionNumber === totalQuestions}
          aria-label={t("mcqEditor.nextQuestion")}
          className="size-11 md:size-9"
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>

      <p aria-live="polite" className="min-h-5 text-xs font-medium text-destructive dark:text-red-400">
        {error}
      </p>
    </nav>
  );
}

export function QuestionEditor({
  mode,
  initialData,
  onSave,
  onCancel,
  darkMode,
  questionNumber,
  totalQuestions,
  onNext,
  onPrevious,
  onJumpTo,
}: QuestionEditorProps) {
  const t = useT();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", "", "", ""]);
  const [correctAnswer, setCorrectAnswer] = useState(0);
  const [explanation, setExplanation] = useState("");
  const [easy, setEasy] = useState("");
  const [keywords, setKeywords] = useState("");
  const [memory, setMemory] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const fieldId = useId();

  useEffect(() => {
    if (mode === "edit" && initialData) {
      setQuestion(initialData.q);
      setOptions([...initialData.opts]);
      setCorrectAnswer(initialData.answer);
      setExplanation(initialData.explanation || "");
      setEasy(initialData.easy || "");
      setKeywords(initialData.keywords || "");
      setMemory(initialData.memory || "");
    } else {
      setQuestion("");
      setOptions(["", "", "", ""]);
      setCorrectAnswer(0);
      setExplanation("");
      setEasy("");
      setKeywords("");
      setMemory("");
    }
    setError("");
  }, [mode, initialData, questionNumber]);

  const handleAddOption = useCallback(() => {
    if (options.length < 26) {
      setOptions((prev) => [...prev, ""]);
    }
  }, [options.length]);

  const handleRemoveOption = useCallback((index: number) => {
    if (options.length <= 2) return;
    const newLength = options.length - 1;
    setOptions((prev) => prev.filter((_, i) => i !== index));
    // Keep the same option marked as correct: removing an option above it shifts it up.
    setCorrectAnswer((curr) => {
      if (index < curr) return curr - 1;
      return Math.min(curr, newLength - 1);
    });
  }, [options.length]);

  const handleOptionChange = useCallback((index: number, value: string) => {
    setOptions((prev) => {
      const newOptions = [...prev];
      newOptions[index] = value;
      return newOptions;
    });
  }, []);

  const handleSubmit = async () => {
    if (isSaving) return;
    setError("");

    if (!question.trim()) {
      setError(t("mcqEditor.errQuestionRequired"));
      return;
    }

    if (options.some((opt) => !opt.trim())) {
      setError(t("mcqEditor.errOptionsEmpty"));
      return;
    }

    if (correctAnswer < 0 || correctAnswer >= options.length) {
      setError(t("mcqEditor.errInvalidAnswer"));
      return;
    }

    const mcq: MCQ = {
      id: initialData?.id || `mcq-${Date.now()}-${Math.random()}`,
      q: question,
      opts: options,
      answer: correctAnswer,
      explanation: explanation || undefined,
      easy: easy || undefined,
      keywords: keywords || undefined,
      memory: memory || undefined,
    };

    setIsSaving(true);
    try {
      await onSave(mcq);
    } catch {
      setError(t("mcqEditor.errSaveQuestion"));
    } finally {
      setIsSaving(false);
    }
  };

  const buttonLabel = mode === "add" ? t("mcqEditor.addQuestion") : t("mcqEditor.applyChanges");
  const headerTitle =
    mode === "add"
      ? t("mcqEditor.addNewQuestion")
      : t("mcqEditor.editingQuestion", { number: questionNumber || "" });
  const HeaderIcon = mode === "add" ? PlusCircle : Pencil;

  return (
    <section
      aria-labelledby={`${fieldId}-title`}
      className="mx-auto w-full max-w-4xl rounded-xl border bg-card text-card-foreground shadow-sm"
    >
      <div className="space-y-4 border-b px-4 py-4 sm:px-6">
        {/* Top row: title and close button */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg",
                mode === "add"
                  ? "bg-success/10 text-success"
                  : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
              )}
            >
              <HeaderIcon className="size-4" />
            </span>
            <h2 id={`${fieldId}-title`} className="min-w-0 text-lg font-semibold leading-tight break-words">
              {headerTitle}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onCancel}
            aria-label={t("mcqEditor.closeEditor")}
            className="size-11 shrink-0 text-muted-foreground hover:text-foreground md:size-9"
          >
            <X className="size-5" aria-hidden="true" />
          </Button>
        </div>

        {/* Navigation: only shown when needed */}
        {questionNumber &&
          totalQuestions &&
          (totalQuestions > 1 || mode === "edit") && (
            <QuestionNavigator
              questionNumber={questionNumber}
              totalQuestions={totalQuestions}
              onPrevious={onPrevious}
              onNext={onNext}
              onJumpTo={onJumpTo || (() => {})}
              darkMode={darkMode}
            />
          )}
      </div>

      <div className="space-y-8 px-4 py-6 sm:px-6">
        {/* Question */}
        <div className="space-y-2">
          <Label htmlFor={`${fieldId}-question`} className="text-sm font-semibold">
            {t("mcqEditor.question")}
          </Label>
          <Textarea
            id={`${fieldId}-question`}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t("mcqEditor.questionPlaceholder")}
            aria-invalid={error === t("mcqEditor.errQuestionRequired") ? true : undefined}
            className="min-h-[100px] resize-y text-base break-words"
            rows={4}
          />
        </div>

        {/* Options */}
        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">{t("mcqEditor.answerOptions")}</legend>
          <p className="text-sm text-muted-foreground">
            {t("mcqEditor.tapLetterHint")}
          </p>
          <div className="space-y-3">
            {options.map((opt, index) => {
              const isCorrect = correctAnswer === index;
              return (
                <div key={index} className="group flex items-start gap-2 sm:gap-3">
                  {/* Letter badge: marks the correct answer */}
                  <button
                    type="button"
                    onClick={() => setCorrectAnswer(index)}
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-lg border text-base font-bold transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      isCorrect
                        ? "border-transparent bg-green-700 text-white"
                        : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    )}
                    title={t("mcqEditor.markCorrect")}
                    aria-label={t("mcqEditor.markOptionCorrect", { label: indexToLetter(index) })}
                    aria-pressed={isCorrect}
                  >
                    {isCorrect ? (
                      <Check className="size-5" aria-hidden="true" />
                    ) : (
                      indexToLetter(index)
                    )}
                  </button>

                  {/* Option input */}
                  <div className="min-w-0 flex-1">
                    <Input
                      value={opt}
                      onChange={(e) => handleOptionChange(index, e.target.value)}
                      placeholder={t("mcqEditor.option", { label: indexToLetter(index) })}
                      aria-label={t(isCorrect ? "mcqEditor.optionCorrect" : "mcqEditor.option", {
                        label: indexToLetter(index),
                      })}
                      aria-invalid={error === t("mcqEditor.errOptionsEmpty") && !opt.trim() ? true : undefined}
                      className={cn("h-11 text-base", isCorrect && "border-success")}
                    />
                  </div>

                  {/* Remove button */}
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleRemoveOption(index)}
                    disabled={options.length <= 2}
                    aria-label={t("mcqEditor.removeOptionLabel", { label: indexToLetter(index) })}
                    title={options.length <= 2 ? t("mcqEditor.needTwoOptions") : t("mcqEditor.removeOption")}
                    className="size-11 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <X aria-hidden="true" />
                  </Button>
                </div>
              );
            })}
          </div>

          {/* Add option button */}
          {options.length < 26 && (
            <Button
              variant="outline"
              onClick={handleAddOption}
              className="mt-1 h-11 w-full border-dashed"
            >
              <Plus aria-hidden="true" />
              {t("mcqEditor.addOptionLabel", { label: indexToLetter(options.length) })}
            </Button>
          )}
        </fieldset>

        {/* Correct answer summary */}
        <div className="flex items-center gap-3 rounded-lg border border-success/30 bg-success/10 p-4">
          <div
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-green-700 text-base font-bold text-white"
          >
            {indexToLetter(correctAnswer)}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-success">
              {t("mcqEditor.correctAnswerIs", { label: indexToLetter(correctAnswer) })}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("mcqEditor.tapToChange")}
            </p>
          </div>
        </div>

        {/* Explanation */}
        <div className="space-y-2">
          <Label htmlFor={`${fieldId}-explanation`} className="text-sm font-semibold">
            {t("mcqEditor.explanation")}{" "}
            <span className="font-normal text-muted-foreground">{t("mcqEditor.optional")}</span>
          </Label>
          <Textarea
            id={`${fieldId}-explanation`}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder={t("mcqEditor.explanationPlaceholder")}
            className="min-h-[80px] resize-y text-base break-words"
            rows={3}
          />
        </div>

        {/* Error message */}
        {error && <FormAlert>{error}</FormAlert>}

        {/* Action buttons */}
        <div className="flex flex-col-reverse gap-3 border-t pt-6 sm:flex-row">
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={isSaving}
            className="h-11 flex-1 text-base font-semibold"
          >
            {t("common.cancel")}
          </Button>
          <Button
            onClick={handleSubmit}
            pending={isSaving}
            pendingText={mode === "add" ? t("mcqEditor.adding") : t("common.saving")}
            className={cn(
              "h-11 flex-1 text-base font-semibold",
              mode === "add" && "bg-green-700 text-white hover:bg-green-800"
            )}
          >
            {buttonLabel}
          </Button>
        </div>
      </div>
    </section>
  );
}
