"use client";

import type React from "react";

import { useId, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { MCQ } from "@/lib/types";

interface MCQJSONEditorProps {
  mcqs: MCQ[];
  onChange: (mcqs: MCQ[]) => void;
  darkMode: boolean;
}

export function MCQJSONEditor({
  mcqs,
  onChange,
}: MCQJSONEditorProps) {
  const t = useT();
  const [jsonText, setJsonText] = useState(JSON.stringify(mcqs, null, 2));
  const [error, setError] = useState("");
  const id = useId();
  const statusId = `${id}-status`;

  const handleJsonChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const text = e.target.value;
    setJsonText(text);
    setError("");

    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        setError(t("mcqEditor.jsonNotArray"));
        return;
      }
      // Basic validation
      const invalidCount = parsed.filter(
        (item: any) =>
          !(
            item &&
            item.q &&
            item.opts &&
            Array.isArray(item.opts) &&
            typeof item.answer === "number"
          )
      ).length;
      if (invalidCount > 0) {
        setError(t("mcqEditor.jsonInvalidItems", { count: invalidCount }));
        return;
      }
      // Every question needs a unique id: the visual editor edits and deletes by id.
      // Items without one get a new id (never the id of whatever was at that position).
      const usedIds = new Set<string>();
      const withIds = parsed.map((item: any) => {
        let id = typeof item.id === "string" && item.id ? item.id : undefined;
        if (!id || usedIds.has(id)) id = crypto.randomUUID();
        usedIds.add(id);
        return id === item.id ? item : { ...item, id };
      });
      onChange(withIds);
    } catch {
      setError(t("mcqEditor.jsonInvalid"));
    }
  };

  return (
    <section className="rounded-xl border bg-card p-4 shadow-xs sm:p-6" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-base font-semibold">
        {t("mcqEditor.rawJson")}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("mcqEditor.rawJsonHint")}
      </p>
      <label htmlFor={`${id}-input`} className="sr-only">
        {t("mcqEditor.jsonLabel")}
      </label>
      <textarea
        id={`${id}-input`}
        value={jsonText}
        onChange={handleJsonChange}
        placeholder={t("mcqEditor.jsonPlaceholder")}
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={statusId}
        className={cn(
          "mt-4 block h-96 w-full resize-y rounded-lg border border-input bg-background p-3 font-mono text-sm text-foreground transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30",
          error && "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20"
        )}
      />
      <p
        id={statusId}
        aria-live="polite"
        className={cn(
          "mt-3 flex items-start gap-2 text-sm",
          error ? "text-destructive dark:text-red-400" : "text-muted-foreground"
        )}
      >
        {error ? (
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
        )}
        <span className="min-w-0 break-words">{error || t("mcqEditor.jsonValid")}</span>
      </p>
    </section>
  );
}
