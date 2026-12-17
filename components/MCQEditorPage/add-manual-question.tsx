"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormAlert } from "@/components/auth/form-alert";
import { Check, X, Plus } from "lucide-react";
import { convertInternalIndexToUser } from "@/lib/mcq-validation";
import { cn } from "@/lib/utils";
import type { MCQ } from "@/lib/types";
import { useT } from "@/lib/i18n/client";

interface AddManualQuestionProps {
  onAdd: (mcq: MCQ) => void;
  onClose: () => void;
  darkMode: boolean;
}

/** The form for adding one question. The page shows it inside a dialog. */
export function AddManualQuestion({
  onAdd,
  onClose,
}: AddManualQuestionProps) {
  const t = useT();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", "", ""]);
  const [correctAnswer, setCorrectAnswer] = useState(0);
  const [explanation, setExplanation] = useState("");
  const [error, setError] = useState("");
  const fieldId = useId();

  const handleAddOption = () => {
    setOptions([...options, ""]);
  };

  const handleRemoveOption = (index: number) => {
    if (options.length > 2) {
      const newOptions = options.filter((_, i) => i !== index);
      setOptions(newOptions);
      if (correctAnswer >= newOptions.length) {
        setCorrectAnswer(newOptions.length - 1);
      }
    }
  };

  const handleOptionChange = (index: number, value: string) => {
    const newOptions = [...options];
    newOptions[index] = value;
    setOptions(newOptions);
  };

  const handleSubmit = () => {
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

    const newMcq: MCQ = {
      id: `mcq-${Date.now()}-${Math.random()}`,
      q: question,
      opts: options,
      answer: correctAnswer,
      explanation: explanation || undefined,
    };

    onAdd(newMcq);

    // Reset form
    setQuestion("");
    setOptions(["", "", ""]);
    setCorrectAnswer(0);
    setExplanation("");
  };

  return (
    <div className="space-y-6">
      {/* Question */}
      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-question`} className="font-semibold">
          {t("mcqEditor.question")}
        </Label>
        <Textarea
          id={`${fieldId}-question`}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t("mcqEditor.questionPlaceholderShort")}
          aria-invalid={error === t("mcqEditor.errQuestionRequired") ? true : undefined}
          className="resize-y text-base break-words"
          rows={3}
        />
      </div>

      {/* Options */}
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold">{t("mcqEditor.options")}</legend>
        <div className="space-y-2">
          {options.map((opt, index) => {
            const label = convertInternalIndexToUser(index);
            return (
              <div key={index} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-500/10 text-sm font-semibold text-blue-700 tabular-nums dark:text-blue-300"
                >
                  {label}
                </span>
                <Input
                  value={opt}
                  onChange={(e) => handleOptionChange(index, e.target.value)}
                  placeholder={t("mcqEditor.option", { label })}
                  aria-label={t("mcqEditor.option", { label })}
                  aria-invalid={error === t("mcqEditor.errOptionsEmpty") && !opt.trim() ? true : undefined}
                  className="h-11 min-w-0 flex-1 text-base"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleRemoveOption(index)}
                  disabled={options.length <= 2}
                  aria-label={t("mcqEditor.removeOptionLabel", { label })}
                  title={options.length <= 2 ? t("mcqEditor.needTwoOptions") : t("mcqEditor.removeOption")}
                  className="size-11 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
            );
          })}
        </div>
        <Button
          variant="outline"
          onClick={handleAddOption}
          className="mt-2 h-11 w-full border-dashed"
        >
          <Plus aria-hidden="true" />
          {t("mcqEditor.addOption")}
        </Button>
      </fieldset>

      {/* Correct answer */}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t("mcqEditor.correctAnswer")}</legend>
        <div className="flex flex-wrap items-center gap-2">
          {options.map((_, index) => {
            const selected = correctAnswer === index;
            return (
              <Button
                key={index}
                variant="outline"
                aria-pressed={selected}
                onClick={() => setCorrectAnswer(index)}
                className={cn(
                  "h-11 md:h-9",
                  selected &&
                    "border-transparent bg-green-700 text-white hover:bg-green-800 hover:text-white dark:bg-green-700 dark:hover:bg-green-800"
                )}
              >
                {selected && <Check aria-hidden="true" />}
                {t("mcqEditor.option", { label: convertInternalIndexToUser(index) })}
              </Button>
            );
          })}
        </div>
      </fieldset>

      {/* Explanation */}
      <div className="space-y-2">
        <Label htmlFor={`${fieldId}-explanation`} className="font-semibold">
          {t("mcqEditor.explanation")}{" "}
          <span className="font-normal text-muted-foreground">{t("mcqEditor.optional")}</span>
        </Label>
        <Textarea
          id={`${fieldId}-explanation`}
          value={explanation}
          onChange={(e) => setExplanation(e.target.value)}
          placeholder={t("mcqEditor.explanationPlaceholderShort")}
          className="resize-y text-base break-words"
          rows={2}
        />
      </div>

      {error && <FormAlert>{error}</FormAlert>}

      {/* Action buttons */}
      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose} className="h-11 md:h-9">
          {t("common.cancel")}
        </Button>
        <Button onClick={handleSubmit} className="h-11 md:h-9">
          <Plus aria-hidden="true" />
          {t("mcqEditor.addQuestion")}
        </Button>
      </div>
    </div>
  );
}
