"use client";

import { useState, useCallback, useEffect, useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormAlert } from "@/components/auth/form-alert";
import { X, Plus, Trash2, Pencil, PlusCircle, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReadingPassage, ReadingQuestion } from "@/lib/types";
import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";
import type { MessageKey } from "@/lib/i18n/translate";

interface ReadingPassageEditorProps {
  mode: "add" | "edit";
  initialData?: ReadingPassage;
  onSave: (passage: ReadingPassage) => void;
  onCancel: () => void;
  darkMode: boolean;
  passageNumber?: number;
  totalPassages?: number;
  onNext?: () => void;
  onPrevious?: () => void;
  onJumpTo?: (passageNumber: number) => void;
}

const generateUniqueId = () => crypto.randomUUID();

/** The three optional study tips, shown under every question. */
const TIP_FIELDS = [
  {
    field: "easy",
    label: "readingEditor.tipEasy" as MessageKey,
    placeholder: "readingEditor.tipEasyPlaceholder" as MessageKey,
    tone: "text-emerald-700 dark:text-emerald-400",
  },
  {
    field: "keywords",
    label: "readingEditor.tipKeywords" as MessageKey,
    placeholder: "readingEditor.tipKeywordsPlaceholder" as MessageKey,
    tone: "text-amber-700 dark:text-amber-400",
  },
  {
    field: "memory",
    label: "readingEditor.tipMemory" as MessageKey,
    placeholder: "readingEditor.tipMemoryPlaceholder" as MessageKey,
    tone: "text-blue-700 dark:text-blue-400",
  },
] as const;

export function ReadingPassageEditor({
  mode,
  initialData,
  onSave,
  onCancel,
  passageNumber,
}: ReadingPassageEditorProps) {
  const t = useT();
  const [header, setHeader] = useState("");
  const [content, setContent] = useState("");
  const [globalOptionsStr, setGlobalOptionsStr] = useState("");
  const [questions, setQuestions] = useState<ReadingQuestion[]>([]);
  const [error, setError] = useState("");
  const fieldId = useId();

  useEffect(() => {
    if (mode === "edit" && initialData) {
      setHeader(initialData.header);
      setContent(initialData.content);
      setGlobalOptionsStr(initialData.globalOptions ? initialData.globalOptions.join(", ") : "");
      setQuestions([...initialData.questions]);
    } else {
      setHeader("");
      setContent("");
      setGlobalOptionsStr("");
      setQuestions([]);
    }
    setError("");
  }, [mode, initialData, passageNumber]);

  const handleAddQuestion = useCallback(() => {
    setQuestions([
      ...questions,
      {
        id: generateUniqueId(),
        text: t("readingEditor.newQuestionText"),
        answer: "",
        options: []
      }
    ]);
  }, [questions, t]);

  const handleRemoveQuestion = useCallback((index: number) => {
    setQuestions(questions.filter((_, i) => i !== index));
  }, [questions]);

  const updateQuestion = (index: number, field: keyof ReadingQuestion, value: any) => {
    const newQs = [...questions];
    newQs[index] = { ...newQs[index], [field]: value };
    setQuestions(newQs);
  };

  const handleSubmit = () => {
    setError("");

    if (!header.trim()) {
      setError(t("readingEditor.headerRequired"));
      return;
    }

    if (!content.trim()) {
      setError(t("readingEditor.contentRequired"));
      return;
    }

    if (questions.length === 0) {
      setError(t("readingEditor.questionRequired"));
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.answer.trim()) {
        setError(t("readingEditor.answerRequired", { number: i + 1 }));
        return;
      }
    }

    const passage: ReadingPassage = {
      id: initialData?.id || generateUniqueId(),
      header,
      content,
      questions,
      globalOptions: globalOptionsStr.trim() ? globalOptionsStr.split(",").map(s => s.trim()).filter(Boolean) : undefined,
    };

    onSave(passage);
  };

  const buttonLabel = mode === "add" ? t("readingEditor.addPassage") : t("readingEditor.jsonApply");
  const headerTitle = mode === "add" ? t("readingEditor.addPassageTitle") : t("readingEditor.editPassageTitle", { number: passageNumber || "" });
  const HeaderIcon = mode === "add" ? PlusCircle : Pencil;

  return (
    <section
      aria-labelledby={`${fieldId}-title`}
      className="mx-auto w-full max-w-4xl rounded-xl border bg-card text-card-foreground shadow-sm"
    >
      <div className="flex items-start justify-between gap-3 border-b px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-lg",
              mode === "add"
                ? "bg-success/10 text-success"
                : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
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
          aria-label={t("readingEditor.closeEditor")}
          className="size-11 shrink-0 text-muted-foreground hover:text-foreground md:size-9"
        >
          <X className="size-5" aria-hidden="true" />
        </Button>
      </div>

      <div className="space-y-8 px-4 py-6 sm:px-6">
        <div className="space-y-2">
          <Label htmlFor={`${fieldId}-header`} className="font-semibold">{t("readingEditor.fieldTitle")}</Label>
          <Input
            id={`${fieldId}-header`}
            value={header}
            onChange={(e) => setHeader(e.target.value)}
            placeholder={t("readingEditor.fieldTitlePlaceholder")}
            aria-invalid={error === t("readingEditor.headerRequired") ? true : undefined}
            className="h-11 text-base md:text-sm"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${fieldId}-content`} className="font-semibold">{t("readingEditor.fieldContent")}</Label>
          <p id={`${fieldId}-content-hint`} className="text-sm text-muted-foreground">
            {rich(t("readingEditor.fieldContentHint"), {
              blank: <code className="rounded bg-muted px-1 font-mono text-foreground">[blank]</code>,
            })}
          </p>
          <Textarea
            id={`${fieldId}-content`}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={t("readingEditor.fieldContentPlaceholder")}
            aria-describedby={`${fieldId}-content-hint`}
            aria-invalid={error === t("readingEditor.contentRequired") ? true : undefined}
            className="min-h-[200px] resize-y text-base break-words"
            rows={8}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${fieldId}-global`} className="font-semibold">
            {t("readingEditor.fieldGlobal")} <span className="font-normal text-muted-foreground">{t("readingEditor.optional")}</span>
          </Label>
          <p id={`${fieldId}-global-hint`} className="text-sm text-muted-foreground">
            {t("readingEditor.fieldGlobalHint")}
          </p>
          <Input
            id={`${fieldId}-global`}
            value={globalOptionsStr}
            onChange={(e) => setGlobalOptionsStr(e.target.value)}
            placeholder={t("readingEditor.fieldGlobalPlaceholder")}
            aria-describedby={`${fieldId}-global-hint`}
            className="h-11 text-base md:text-sm"
          />
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <h3 className="flex items-center gap-2 text-base font-semibold">
              <ListChecks className="size-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              {t("readingEditor.questionsHeading")}
              <span className="text-sm font-normal text-muted-foreground">({questions.length})</span>
            </h3>
            <Button variant="outline" onClick={handleAddQuestion} className="h-11 md:h-9">
              <Plus aria-hidden="true" />
              {t("readingEditor.addQuestion")}
            </Button>
          </div>

          <div className="space-y-4">
            {questions.map((q, index) => {
              const qId = `${fieldId}-q${index}`;
              return (
                <div
                  key={q.id}
                  role="group"
                  aria-labelledby={`${qId}-title`}
                  className="min-w-0 space-y-4 rounded-lg border bg-muted/40 p-3 sm:p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 id={`${qId}-title`} className="text-sm font-semibold">{t("readingEditor.questionNumber", { number: index + 1 })}</h4>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveQuestion(index)}
                      aria-label={t("readingEditor.removeQuestionNumber", { number: index + 1 })}
                      title={t("readingEditor.removeQuestion")}
                      className="size-11 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor={`${qId}-text`} className="text-xs font-semibold">
                      {t("readingEditor.fieldQuestionText")}
                    </Label>
                    <Input
                      id={`${qId}-text`}
                      value={q.text}
                      onChange={(e) => updateQuestion(index, "text", e.target.value)}
                      placeholder={t("readingEditor.fieldQuestionTextPlaceholder")}
                      aria-describedby={`${qId}-text-hint`}
                      className="h-11 bg-background text-base md:text-sm"
                    />
                    <p id={`${qId}-text-hint`} className="text-xs text-muted-foreground">
                      {t("readingEditor.fieldQuestionTextHint")}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor={`${qId}-answer`} className="text-xs font-semibold">
                        {t("readingEditor.fieldAnswer")}
                      </Label>
                      <Input
                        id={`${qId}-answer`}
                        value={q.answer}
                        onChange={(e) => updateQuestion(index, "answer", e.target.value)}
                        placeholder={t("readingEditor.fieldAnswerPlaceholder")}
                        aria-invalid={error === t("readingEditor.answerRequired", { number: index + 1 }) ? true : undefined}
                        className="h-11 border-success/60 bg-background text-base md:text-sm"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor={`${qId}-options`} className="text-xs font-semibold">
                        {t("readingEditor.fieldOptions")} <span className="font-normal text-muted-foreground">{t("readingEditor.fieldOptionsHint")}</span>
                      </Label>
                      <Input
                        id={`${qId}-options`}
                        value={q.options ? q.options.join(", ") : ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateQuestion(index, "options", val.trim() ? val.split(",").map(s => s.trim()).filter(Boolean) : undefined);
                        }}
                        placeholder={t("readingEditor.fieldOptionsPlaceholder")}
                        className="h-11 bg-background text-base md:text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {TIP_FIELDS.map((tip) => (
                      <div key={tip.field} className="space-y-1.5">
                        <Label htmlFor={`${qId}-${tip.field}`} className={cn("text-xs font-semibold", tip.tone)}>
                          {t(tip.label)}
                        </Label>
                        <Textarea
                          id={`${qId}-${tip.field}`}
                          value={q[tip.field] || ""}
                          onChange={(e) => updateQuestion(index, tip.field, e.target.value)}
                          placeholder={t(tip.placeholder)}
                          rows={2}
                          className="bg-background text-base break-words md:text-sm"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            {questions.length === 0 && (
              <div className="rounded-lg border border-dashed px-4 py-6 text-center">
                <p className="text-sm font-medium">{t("readingEditor.noQuestionsTitle")}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("readingEditor.noQuestionsBody")}
                </p>
              </div>
            )}
          </div>
        </div>

        {error && <FormAlert>{error}</FormAlert>}

        <div className="flex flex-col-reverse gap-3 border-t pt-6 sm:flex-row">
          <Button variant="outline" onClick={onCancel} className="h-11 flex-1 text-base font-semibold">
            {t("common.cancel")}
          </Button>
          <Button
            onClick={handleSubmit}
            className={cn(
              "h-11 flex-1 text-base font-semibold",
              mode === "add"
                ? "bg-green-700 text-white hover:bg-green-800"
                : "bg-emerald-700 text-white hover:bg-emerald-800"
            )}
          >
            {buttonLabel}
          </Button>
        </div>
      </div>
    </section>
  );
}
