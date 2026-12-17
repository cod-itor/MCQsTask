"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TipFields } from "@/components/editor/fields";
import { cn } from "@/lib/utils";
import type { MCQ } from "@/lib/types";
import { useT } from "@/lib/i18n/client";

/** 0 → "A", 1 → "B", … */
export const indexToLetter = (index: number): string => String.fromCharCode(65 + index);

const MAX_OPTIONS = 26;
const MIN_OPTIONS = 2;

/** A new, empty question: four options, the first marked correct until the author picks one. */
export const blankMcq = (): MCQ => ({
  id: crypto.randomUUID(),
  q: "",
  opts: ["", "", "", ""],
  answer: 0,
});

interface QuestionFormProps {
  value: MCQ;
  /** Called on every edit with the updated question (edits apply straight away). */
  onChange: (mcq: MCQ) => void;
  /** Focus the question field when the form opens (a just-added question). */
  autoFocus?: boolean;
}

/**
 * Edits one multiple-choice question in place. Used for new and existing questions,
 * so options, labels and the correct-answer toggle are the same everywhere.
 */
export function QuestionForm({ value, onChange, autoFocus = false }: QuestionFormProps) {
  const t = useT();
  const fieldId = useId();
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const optionRefs = useRef<(HTMLInputElement | null)[]>([]);
  const focusOptionRef = useRef<number | null>(null);

  useEffect(() => {
    if (autoFocus) questionRef.current?.focus();
  }, [autoFocus]);

  // After "Add option", move focus into the new field.
  useEffect(() => {
    if (focusOptionRef.current !== null) {
      optionRefs.current[focusOptionRef.current]?.focus();
      focusOptionRef.current = null;
    }
  }, [value.opts.length]);

  const update = (patch: Partial<MCQ>) => {
    const next = { ...value, ...patch };
    // Leave out empty optional fields, as saving always did.
    for (const key of ["explanation", "easy", "keywords", "memory"] as const) {
      if (key in patch && !next[key]) delete next[key];
    }
    onChange(next);
  };

  const setOption = (index: number, text: string) => {
    const opts = [...value.opts];
    opts[index] = text;
    update({ opts });
  };

  const addOption = () => {
    if (value.opts.length >= MAX_OPTIONS) return;
    focusOptionRef.current = value.opts.length;
    update({ opts: [...value.opts, ""] });
  };

  const removeOption = (index: number) => {
    if (value.opts.length <= MIN_OPTIONS) return;
    const opts = value.opts.filter((_, i) => i !== index);
    // Keep the same option marked correct: removing one above it shifts it up.
    let answer = value.answer;
    if (index < answer) answer -= 1;
    answer = Math.min(answer, opts.length - 1);
    update({ opts, answer });
  };

  return (
    <div className="space-y-6">
      {/* Question */}
      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-question`} className="text-sm font-semibold">
          {t("mcqEditor.question")}
        </Label>
        <Textarea
          ref={questionRef}
          id={`${fieldId}-question`}
          value={value.q}
          onChange={(e) => update({ q: e.target.value })}
          placeholder={t("mcqEditor.questionPlaceholder")}
          className="min-h-24 resize-y text-base break-words"
          rows={3}
        />
      </div>

      {/* Options */}
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t("mcqEditor.answerOptions")}</legend>
        <p className="text-sm text-muted-foreground">{t("mcqEditor.tapLetterHint")}</p>
        <ul className="space-y-2">
          {value.opts.map((opt, index) => {
            const isCorrect = value.answer === index;
            const label = indexToLetter(index);
            return (
              <li key={index} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => update({ answer: index })}
                  aria-label={t("mcqEditor.markOptionCorrect", { label })}
                  aria-pressed={isCorrect}
                  title={t("mcqEditor.markCorrect")}
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-lg border text-base font-bold transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    isCorrect
                      ? "border-transparent bg-green-700 text-white"
                      : "bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  )}
                >
                  {isCorrect ? <Check className="size-5" aria-hidden="true" /> : label}
                </button>
                <div className="relative min-w-0 flex-1">
                  <Input
                    ref={(el) => {
                      optionRefs.current[index] = el;
                    }}
                    value={opt}
                    onChange={(e) => setOption(index, e.target.value)}
                    onKeyDown={(e) => {
                      // Enter in the last option adds another one.
                      if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && index === value.opts.length - 1) {
                        e.preventDefault();
                        addOption();
                      }
                    }}
                    placeholder={t("mcqEditor.option", { label })}
                    aria-label={t(isCorrect ? "mcqEditor.optionCorrect" : "mcqEditor.option", { label })}
                    className={cn(
                      "h-11 text-base md:text-sm",
                      isCorrect && "border-green-700/60 pr-20 dark:border-green-500/60"
                    )}
                  />
                  {isCorrect && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded bg-success/10 px-1.5 py-0.5 text-xs font-semibold text-success"
                    >
                      {t("editorUi.correct")}
                    </span>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => removeOption(index)}
                  disabled={value.opts.length <= MIN_OPTIONS}
                  aria-label={t("mcqEditor.removeOptionLabel", { label })}
                  title={
                    value.opts.length <= MIN_OPTIONS ? t("mcqEditor.needTwoOptions") : t("mcqEditor.removeOption")
                  }
                  className="size-11 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <X className="size-5 lg:size-4" aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
        {value.opts.length < MAX_OPTIONS && (
          <Button variant="outline" onClick={addOption} className="h-11 w-full border-dashed lg:h-9">
            <Plus aria-hidden="true" />
            {t("mcqEditor.addOptionLabel", { label: indexToLetter(value.opts.length) })}
          </Button>
        )}
      </fieldset>

      {/* Explanation */}
      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-explanation`} className="text-sm font-semibold">
          {t("mcqEditor.explanation")}{" "}
          <span className="font-normal text-muted-foreground">{t("mcqEditor.optional")}</span>
        </Label>
        <Textarea
          id={`${fieldId}-explanation`}
          value={value.explanation ?? ""}
          onChange={(e) => update({ explanation: e.target.value })}
          placeholder={t("mcqEditor.explanationPlaceholder")}
          className="min-h-20 resize-y text-base break-words md:text-sm"
          rows={3}
        />
      </div>

      <TipFields value={value} onChange={(field, text) => update({ [field]: text })} />
    </div>
  );
}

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
  /** Accepted for compatibility; previous / next cover navigation. */
  onJumpTo?: (questionNumber: number) => void;
}

/**
 * One question in a card with Cancel and Save, for editing outside the editor page
 * (practice mode edits the current question this way). Uses the same form.
 */
export function QuestionEditor({
  mode,
  initialData,
  onSave,
  onCancel,
  questionNumber,
  totalQuestions,
  onNext,
  onPrevious,
}: QuestionEditorProps) {
  const t = useT();
  const [draft, setDraft] = useState<MCQ>(() => (initialData ? { ...initialData, opts: [...initialData.opts] } : blankMcq()));
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const titleId = useId();

  const handleSubmit = async () => {
    if (isSaving) return;
    setError("");
    if (!draft.q.trim()) return setError(t("mcqEditor.errQuestionRequired"));
    if (draft.opts.some((opt) => !opt.trim())) return setError(t("mcqEditor.errOptionsEmpty"));
    if (draft.answer < 0 || draft.answer >= draft.opts.length) return setError(t("mcqEditor.errInvalidAnswer"));
    setIsSaving(true);
    try {
      // Cleared optional fields are sent as undefined, so a caller that merges
      // with the saved question still clears them.
      await onSave({ explanation: undefined, easy: undefined, keywords: undefined, memory: undefined, ...draft });
    } catch {
      setError(t("mcqEditor.errSaveQuestion"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section aria-labelledby={titleId} className="w-full rounded-xl border bg-card text-card-foreground shadow-sm">
      <div className="flex items-center gap-2 border-b px-4 py-3 sm:px-6">
        <h2 id={titleId} className="min-w-0 flex-1 text-lg font-semibold">
          {mode === "add" ? t("mcqEditor.addNewQuestion") : t("mcqEditor.editingQuestion", { number: questionNumber || "" })}
        </h2>
        {questionNumber && totalQuestions ? (
          <nav aria-label={t("mcqEditor.questionNavigation")} className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={onPrevious}
              disabled={!onPrevious || questionNumber === 1}
              aria-label={t("mcqEditor.previousQuestion")}
              className="size-11 lg:size-9"
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <span className="px-1 text-sm text-muted-foreground tabular-nums">
              {t("editorUi.position", { current: questionNumber, total: totalQuestions })}
            </span>
            <Button
              variant="outline"
              size="icon"
              onClick={onNext}
              disabled={!onNext || questionNumber === totalQuestions}
              aria-label={t("mcqEditor.nextQuestion")}
              className="size-11 lg:size-9"
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </nav>
        ) : null}
      </div>
      <div className="space-y-6 px-4 py-5 sm:px-6">
        <QuestionForm value={draft} onChange={setDraft} autoFocus={mode === "add"} />
        {error && <FormAlert>{error}</FormAlert>}
        <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onCancel} disabled={isSaving} className="h-11 lg:h-9">
            {t("common.cancel")}
          </Button>
          <Button
            onClick={handleSubmit}
            pending={isSaving}
            pendingText={t("common.saving")}
            className="h-11 lg:h-9"
          >
            {mode === "add" ? t("mcqEditor.addQuestion") : t("mcqEditor.applyChanges")}
          </Button>
        </div>
      </div>
    </section>
  );
}
