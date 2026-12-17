"use client";
import { useId, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { HelpCircle, Copy, Check, ChevronDown, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";

interface HowToImportModalProps {
  category: "mcq" | "reading" | "Audio Flashcard";
  darkMode: boolean;
  /** Show only the icon on small screens (the label stays available to screen readers). */
  compact?: boolean;
}

export function HowToImportModal({ category, compact = false }: HowToImportModalProps) {
  const t = useT();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          className={cn(
            "h-11 gap-2 text-blue-700 hover:bg-blue-500/10 hover:text-blue-800 md:h-9 dark:text-blue-300 dark:hover:text-blue-200",
            compact && "w-11 px-0 sm:w-auto sm:px-3"
          )}
          title={compact ? t("importHelp.button") : undefined}
        >
          <HelpCircle aria-hidden="true" />
          <span className={compact ? "sr-only sm:not-sr-only" : undefined}>{t("importHelp.button")}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] w-[calc(100%-2rem)] overflow-y-auto overscroll-contain sm:max-w-2xl supports-[height:100dvh]:max-h-[85dvh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <HelpCircle className="size-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            {t("importHelp.title")}
          </DialogTitle>
          <DialogDescription>
            {t("importHelp.description")}
          </DialogDescription>
        </DialogHeader>
        <ImportFormatHelp category={category} />
      </DialogContent>
    </Dialog>
  );
}

/** The file format example and the AI prompt. Shown inline in the import panel and in the help dialog. */
export function ImportFormatHelp({ category }: { category: HowToImportModalProps["category"] }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [showAIInstructions, setShowAIInstructions] = useState(false);
  const aiPanelId = useId();

  // The JSON examples and the AI prompts stay in English: the prompt instructs an AI.
  const getFormatDetails = () => {
    switch (category) {
      case "mcq":
        return {
          title: t("importHelp.formatMcq"),
          format: `[\n  {\n    "q": "What is the chemical formula for water?",\n    "options": ["H<sub>2</sub>O", "CO<sub>2</sub>", "O<sub>2</sub>", "NaCl"],\n    "answer": "H<sub>2</sub>O",\n    "explanation": "Water is two hydrogen atoms and one oxygen atom.<br><br><b>Note:</b> Easy to remember!"\n  }\n]`,
          prompt: `Please generate a set of multiple choice questions based on the following text. Format the output strictly as a JSON array where each object has the properties: "q" (the question string), "options" (an array of 4 string options), "answer" (the correct string option which must exactly match one of the items in the options array), and optionally "explanation" (string). You can use standard HTML tags like <b>, <i>, <br>, <sub>, and <sup> directly inside the strings for rich formatting. Text: [paste your text here]`
        };
      case "reading":
        return {
          title: t("importHelp.formatReading"),
          format: `[\n  {\n    "title": "Passage Title",\n    "content": "Paragraph 1...\\n\\nParagraph 2...",\n    "questions": [\n      {\n        "q": "What does <b>HTML</b> stand for?",\n        "options": ["A", "B", "C"],\n        "answer": "A"\n      }\n    ]\n  }\n]`,
          prompt: `Please format the following reading passage and its questions strictly as a JSON array. Each object in the array should represent a passage with properties: "title" (string), "content" (string, use \\n\\n for paragraphs), and "questions" (an array of question objects). Each question object must have: "q" (string), "options" (array of strings), and "answer" (the correct option as a string). You can use standard HTML tags like <b>, <i>, <br>, <sub>, and <sup> directly inside the strings for rich formatting. Text: [paste your text here]`
        };
      case "Audio Flashcard":
        return {
          title: t("importHelp.formatAudio"),
          format: `[\n  {\n    "q": "Water",\n    "a": "<b>H<sub>2</sub>O</b><br><br><b>Note:</b> Essential for life."\n  },\n  {\n    "q": "Benevolent",\n    "a": "Well meaning and kindly"\n  }\n]`,
          prompt: `Please extract the key vocabulary words from the following text and format them strictly as a JSON array. Each object in the array should have a property "q" whose value is the word string, and an optional property "a" whose value is the definition or translation. You can use standard HTML tags like <b>, <i>, <br>, <sub>, and <sup> directly inside the strings for rich formatting (e.g. for chemistry or to append a <b>Note:</b> section to the answer). Text: [paste your text here]`
        };
    }
  };

  const details = getFormatDetails();

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(details.prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("importHelp.copyFailed"));
    }
  };

  return (
    <div className="min-w-0 space-y-6 py-2">
      <div className="min-w-0">
        <h3 className="mb-2 text-sm font-semibold">{t("importHelp.example", { format: details.title })}</h3>
        <pre className="overflow-x-auto rounded-lg border bg-muted p-4 font-mono text-sm text-emerald-700 dark:bg-background dark:text-emerald-400">
          {details.format}
        </pre>
      </div>

      <div className="rounded-xl border bg-muted/40">
        <button
          type="button"
          aria-expanded={showAIInstructions}
          aria-controls={aiPanelId}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl p-4 text-left font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          onClick={() => setShowAIInstructions(!showAIInstructions)}
        >
          <span className="flex items-center gap-2">
            <Sparkles className="size-5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {t("importHelp.aiTitle")}
          </span>
          <ChevronDown
            className={cn(
              "size-5 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
              showAIInstructions && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>

        {showAIInstructions && (
          <div id={aiPanelId} className="px-4 pb-4 text-sm text-muted-foreground">
            <p className="mb-4 leading-relaxed">
              {rich(t("importHelp.aiBody"), {
                ext: <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">.json</code>,
              })}
            </p>

            <div className="relative">
              <p className="rounded-lg border bg-background p-4 pr-14 leading-relaxed break-words text-foreground">
                {details.prompt}
              </p>
              <Button
                size="icon"
                variant="ghost"
                onClick={handleCopyPrompt}
                className="absolute top-1.5 right-1.5 size-11 md:size-9"
                aria-label={copied ? t("importHelp.promptCopied") : t("importHelp.copyPrompt")}
                title={t("importHelp.copyPrompt")}
              >
                {copied ? (
                  <Check className="text-success" aria-hidden="true" />
                ) : (
                  <Copy className="text-muted-foreground" aria-hidden="true" />
                )}
              </Button>
              <span aria-live="polite" className="sr-only">
                {copied ? t("importHelp.promptCopiedLive") : ""}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
