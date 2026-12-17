"use client";

import type React from "react";
import { useId, useState } from "react";
import { ChevronDown, Lightbulb } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";

export type TipField = "easy" | "keywords" | "memory";
export type Tips = Partial<Record<TipField, string>>;

const TIPS: { field: TipField; label: MessageKey; placeholder: MessageKey; tone: string }[] = [
  {
    field: "easy",
    label: "editorUi.tipEasy",
    placeholder: "editorUi.tipEasyPlaceholder",
    tone: "text-emerald-700 dark:text-emerald-400",
  },
  {
    field: "keywords",
    label: "editorUi.tipKeywords",
    placeholder: "editorUi.tipKeywordsPlaceholder",
    tone: "text-amber-700 dark:text-amber-400",
  },
  {
    field: "memory",
    label: "editorUi.tipMemory",
    placeholder: "editorUi.tipMemoryPlaceholder",
    tone: "text-blue-700 dark:text-blue-400",
  },
];

/**
 * The three optional study tips (easy explanation, key words, memory tip), folded
 * away until needed. Opens by itself when the item already has tips.
 */
export function TipFields({
  value,
  onChange,
  compact = false,
}: {
  value: Tips;
  onChange: (field: TipField, text: string) => void;
  /** Smaller, for tips inside a list of questions. */
  compact?: boolean;
}) {
  const t = useT();
  const id = useId();
  const filled = TIPS.filter((tip) => value[tip.field]?.trim()).length;
  const [open, setOpen] = useState(filled > 0);

  return (
    <div className={cn("rounded-lg border", compact ? "bg-background" : "bg-muted/30")}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-tips`}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <Lightbulb className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <span className="flex-1">
          {t("editorUi.studyTips")}{" "}
          <span className="font-normal text-muted-foreground">
            {filled > 0 ? t("editorUi.tipsFilled", { count: filled }) : t("editorUi.optional")}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
            open && "rotate-180"
          )}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div id={`${id}-tips`} className={cn("grid gap-3 px-3 pb-3", !compact && "sm:grid-cols-3")}>
          {TIPS.map((tip) => (
            <div key={tip.field} className="space-y-1.5">
              <Label htmlFor={`${id}-${tip.field}`} className={cn("text-xs font-semibold", tip.tone)}>
                {t(tip.label)}
              </Label>
              <Textarea
                id={`${id}-${tip.field}`}
                value={value[tip.field] ?? ""}
                onChange={(e) => onChange(tip.field, e.target.value)}
                placeholder={t(tip.placeholder)}
                rows={2}
                className="min-h-16 bg-background text-base break-words md:text-sm"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const splitList = (text: string) =>
  text.trim() ? text.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
const sameList = (a?: string[], b?: string[]) => (a ?? []).join("\u0000") === (b ?? []).join("\u0000");

/**
 * A comma-separated list in one text field. Keeps what the user types (including a
 * trailing comma) and reports the parsed list; resyncs when the list changes elsewhere.
 */
export function CommaListInput({
  value,
  onChange,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: string[] | undefined;
  onChange: (list: string[] | undefined) => void;
}) {
  const [text, setText] = useState(() => (value ?? []).join(", "));
  // When the list changes from outside (undo, revert, JSON edits), show it.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (!sameList(splitList(text), value)) setText((value ?? []).join(", "));
  }
  return (
    <Input
      {...props}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(splitList(e.target.value));
      }}
      className={className}
    />
  );
}
