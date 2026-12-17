"use client";

import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { ListChecks, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CommaListInput, TipFields } from "@/components/editor/fields";
import type { ReadingPassage, ReadingQuestion } from "@/lib/types";
import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";

/** A new passage with one empty question. */
export const blankPassage = (): ReadingPassage => ({
  id: crypto.randomUUID(),
  header: "",
  content: "",
  questions: [blankReadingQuestion()],
  globalOptions: [],
});

function blankReadingQuestion(): ReadingQuestion {
  return { id: crypto.randomUUID(), text: "", answer: "", options: [] };
}

interface ReadingPassageFormProps {
  value: ReadingPassage;
  /** Called on every edit with the updated passage (edits apply straight away). */
  onChange: (passage: ReadingPassage) => void;
  /** Focus the title when the form opens (a just-added passage). */
  autoFocus?: boolean;
}

/** Edits one reading passage and its fill-in-the-blank questions in place. */
export function ReadingPassageForm({ value, onChange, autoFocus = false }: ReadingPassageFormProps) {
  const t = useT();
  const fieldId = useId();
  const headerRef = useRef<HTMLInputElement>(null);
  const focusQuestionRef = useRef<string | null>(null);
  // The latest passage, for Undo after a question was removed.
  const valueRef = useRef(value);
  useLayoutEffect(() => {
    valueRef.current = value;
  });

  useEffect(() => {
    if (autoFocus) headerRef.current?.focus();
  }, [autoFocus]);

  // After "Add question", move focus into its text field.
  useEffect(() => {
    if (focusQuestionRef.current) {
      document.getElementById(`${fieldId}-${focusQuestionRef.current}-text`)?.focus();
      focusQuestionRef.current = null;
    }
  }, [value.questions.length, fieldId]);

  const update = (patch: Partial<ReadingPassage>) => onChange({ ...value, ...patch });

  const updateQuestion = (id: string, patch: Partial<ReadingQuestion>) => {
    update({
      questions: value.questions.map((q) => {
        if (q.id !== id) return q;
        const next = { ...q, ...patch };
        for (const key of ["easy", "keywords", "memory"] as const) {
          if (key in patch && !next[key]) delete next[key];
        }
        return next;
      }),
    });
  };

  const addQuestion = () => {
    const q = blankReadingQuestion();
    focusQuestionRef.current = q.id;
    update({ questions: [...value.questions, q] });
  };

  const removeQuestion = (id: string, number: number) => {
    const index = value.questions.findIndex((q) => q.id === id);
    if (index < 0) return;
    const removed = value.questions[index];
    update({ questions: value.questions.filter((q) => q.id !== id) });
    toast.success(t("editorUi.removedQuestion", { number }), {
      action: {
        label: t("readingEditor.undo"),
        onClick: () => {
          const current = valueRef.current;
          if (current.questions.some((q) => q.id === id)) return;
          const questions = [...current.questions];
          questions.splice(Math.min(index, questions.length), 0, removed);
          onChange({ ...current, questions });
        },
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-header`} className="font-semibold">
          {t("readingEditor.fieldTitle")}
        </Label>
        <Input
          ref={headerRef}
          id={`${fieldId}-header`}
          value={value.header}
          onChange={(e) => update({ header: e.target.value })}
          placeholder={t("readingEditor.fieldTitlePlaceholder")}
          className="h-11 text-base md:text-sm"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-content`} className="font-semibold">
          {t("readingEditor.fieldContent")}
        </Label>
        <p id={`${fieldId}-content-hint`} className="text-sm text-muted-foreground">
          {rich(t("readingEditor.fieldContentHint"), {
            blank: <code className="rounded bg-muted px-1 font-mono text-foreground">[blank]</code>,
          })}
        </p>
        <Textarea
          id={`${fieldId}-content`}
          value={value.content}
          onChange={(e) => update({ content: e.target.value })}
          placeholder={t("readingEditor.fieldContentPlaceholder")}
          aria-describedby={`${fieldId}-content-hint`}
          className="min-h-48 resize-y text-base break-words md:text-sm"
          rows={8}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-global`} className="font-semibold">
          {t("readingEditor.fieldGlobal")}{" "}
          <span className="font-normal text-muted-foreground">{t("readingEditor.optional")}</span>
        </Label>
        <p id={`${fieldId}-global-hint`} className="text-sm text-muted-foreground">
          {t("readingEditor.fieldGlobalHint")}
        </p>
        <CommaListInput
          id={`${fieldId}-global`}
          value={value.globalOptions}
          onChange={(list) => update({ globalOptions: list })}
          placeholder={t("readingEditor.fieldGlobalPlaceholder")}
          aria-describedby={`${fieldId}-global-hint`}
          className="h-11 text-base md:text-sm"
        />
      </div>

      <section aria-labelledby={`${fieldId}-questions`} className="space-y-3">
        <div className="flex items-center justify-between gap-2 border-b pb-2">
          <h3 id={`${fieldId}-questions`} className="flex items-center gap-2 text-base font-semibold">
            <ListChecks className="size-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            {t("readingEditor.questionsHeading")}
            <span className="text-sm font-normal text-muted-foreground">({value.questions.length})</span>
          </h3>
        </div>

        {value.questions.length === 0 && (
          <div className="rounded-lg border border-dashed px-4 py-6 text-center">
            <p className="text-sm font-medium">{t("readingEditor.noQuestionsTitle")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t("readingEditor.noQuestionsBody")}</p>
          </div>
        )}

        <ol className="space-y-3">
          {value.questions.map((q, index) => {
            const qId = `${fieldId}-${q.id}`;
            const number = index + 1;
            return (
              <li
                key={q.id}
                aria-labelledby={`${qId}-title`}
                className="min-w-0 space-y-3 rounded-xl border bg-muted/30 p-3 sm:p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 id={`${qId}-title`} className="text-sm font-semibold">
                    {t("readingEditor.questionNumber", { number })}
                  </h4>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => removeQuestion(q.id, number)}
                    aria-label={t("readingEditor.removeQuestionNumber", { number })}
                    title={t("readingEditor.removeQuestion")}
                    className="size-11 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor={`${qId}-text`} className="text-xs font-semibold">
                    {t("readingEditor.fieldQuestionText")}
                  </Label>
                  <Input
                    id={`${qId}-text`}
                    value={q.text}
                    onChange={(e) => updateQuestion(q.id, { text: e.target.value })}
                    placeholder={t("readingEditor.fieldQuestionTextPlaceholder")}
                    aria-describedby={`${qId}-text-hint`}
                    className="h-11 bg-background text-base md:text-sm"
                  />
                  <p id={`${qId}-text-hint`} className="text-xs text-muted-foreground">
                    {t("readingEditor.fieldQuestionTextHint")}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`${qId}-answer`} className="text-xs font-semibold text-success">
                      {t("readingEditor.fieldAnswer")}
                    </Label>
                    <Input
                      id={`${qId}-answer`}
                      value={q.answer}
                      onChange={(e) => updateQuestion(q.id, { answer: e.target.value })}
                      placeholder={t("readingEditor.fieldAnswerPlaceholder")}
                      className="h-11 border-success/60 bg-background text-base md:text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`${qId}-options`} className="text-xs font-semibold">
                      {t("readingEditor.fieldOptions")}{" "}
                      <span className="font-normal text-muted-foreground">{t("readingEditor.fieldOptionsHint")}</span>
                    </Label>
                    <CommaListInput
                      id={`${qId}-options`}
                      value={q.options}
                      onChange={(list) => updateQuestion(q.id, { options: list })}
                      placeholder={t("readingEditor.fieldOptionsPlaceholder")}
                      className="h-11 bg-background text-base md:text-sm"
                    />
                  </div>
                </div>

                <TipFields compact value={q} onChange={(field, text) => updateQuestion(q.id, { [field]: text })} />
              </li>
            );
          })}
        </ol>

        <Button variant="outline" onClick={addQuestion} className="h-11 w-full border-dashed md:h-9">
          <Plus aria-hidden="true" />
          {t("readingEditor.addQuestion")}
        </Button>
      </section>
    </div>
  );
}
