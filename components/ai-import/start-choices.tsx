"use client";

// The import panel's entry cards and flow names. Kept apart from the flows themselves,
// which are loaded only when a flow opens (they carry the parser and preview).

import { ArrowRight, ClipboardPaste, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { ImportKind } from "@/lib/import/types";

export type ImportFlow = "ai" | "paste";

/** Maps the editors' category names to the importer's kinds. */
export function kindForCategory(category: "mcq" | "reading" | "Audio Flashcard"): ImportKind {
  return category === "Audio Flashcard" ? "listening" : category;
}

/** The two big entry cards shown at the top of the import panel. */
export function ImportStartChoices({ onChoose }: { onChoose: (flow: ImportFlow) => void }) {
  const t = useT();
  const cards = [
    {
      flow: "ai" as const,
      icon: Sparkles,
      title: t("aiImport.entryTitle"),
      body: t("aiImport.entryBody"),
      tone: "bg-gradient-to-br from-violet-500/15 to-blue-500/10 text-violet-700 dark:text-violet-300",
    },
    {
      flow: "paste" as const,
      icon: ClipboardPaste,
      title: t("aiImport.pasteTitle"),
      body: t("aiImport.pasteBody"),
      tone: "bg-primary/10 text-primary dark:text-blue-400",
    },
  ];
  return (
    <div className="grid gap-2">
      {cards.map(({ flow, icon: Icon, title, body, tone }) => (
        <button
          key={flow}
          type="button"
          onClick={() => onChoose(flow)}
          className={cn(
            "flex w-full items-start gap-3 rounded-xl border bg-background p-4 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50",
            flow === "ai" && "border-violet-500/40"
          )}
        >
          <span aria-hidden="true" className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", tone)}>
            <Icon className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{title}</span>
            <span className="mt-0.5 block text-sm text-pretty text-muted-foreground">{body}</span>
          </span>
          <ArrowRight className="mt-3 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
