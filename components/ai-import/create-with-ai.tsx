"use client";

import { useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, ClipboardPaste, Copy, ExternalLink, Info, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";
import type { ImportKind } from "@/lib/import";
import {
  AI_LINKS,
  BATCH_SIZE,
  MAX_COUNT,
  MIN_COUNT,
  buildPrompt,
  clampCount,
  type Difficulty,
  type OutputLanguage,
  type PromptMode,
} from "@/lib/import/prompt";
import { PasteStep } from "./paste-step";

export type ImportFlow = "ai" | "paste";

/** Maps the editors' category names to the importer's kinds. */
export function kindForCategory(category: "mcq" | "reading" | "Audio Flashcard"): ImportKind {
  return category === "Audio Flashcard" ? "listening" : category;
}

interface CreateWithAIProps {
  kind: ImportKind;
  /** "ai": the 3-step AI flow. "paste": only the paste step, for questions the user already has. */
  flow: ImportFlow;
  /** Text to start the paste step with (e.g. a dropped .txt file). */
  initialText?: string;
  /** Receives the validated items as a JSON file; hand it to the editor's file import. */
  onImport: (file: File) => Promise<void> | void;
  /** Leaves the flow (back to the import choices). */
  onExit: () => void;
}

const COUNTS = [10, 20, 30, 50] as const;
const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard", "mixed"];
const LANGUAGES: OutputLanguage[] = ["en", "km", "same"];

/** A row of single-choice chips (radio semantics). */
function ChipGroup<V extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V | null;
  options: { value: V; label: string }[];
  onChange: (v: V) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <p id={id} className="text-sm font-semibold">
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-2">
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => onChange(o.value)}
              className={cn(
                "min-h-11 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:min-h-9",
                checked
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background hover:bg-accent dark:bg-input/30"
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Copies text; falls back to a hidden textarea where the Clipboard API is blocked. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const el = document.createElement("textarea");
      el.value = text;
      el.setAttribute("readonly", "");
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand("copy");
      el.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/**
 * "Create with AI": 1. choose what to make, 2. copy a ready-made prompt into
 * ChatGPT / Claude / Gemini, 3. paste the answer, check it and add it.
 * With flow="paste" it is just step 3, for questions from Word or Google Docs.
 */
export function CreateWithAI({ kind, flow, initialText, onImport, onExit }: CreateWithAIProps) {
  const t = useT();
  const [step, setStep] = useState<1 | 2 | 3>(flow === "paste" ? 3 : 1);
  const [mode, setMode] = useState<PromptMode>("generate");
  const [count, setCount] = useState(20);
  const [customCount, setCustomCount] = useState("");
  const [difficulty, setDifficulty] = useState<Difficulty>("mixed");
  const [language, setLanguage] = useState<OutputLanguage>("same");
  const [notes, setNotes] = useState("");
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const headingId = useId();
  const promptId = useId();

  const prompt = useMemo(
    () => buildPrompt({ kind, mode, count, difficulty, language, notes }),
    [kind, mode, count, difficulty, language, notes]
  );

  const back = () => {
    if (flow === "paste" || step === 1) onExit();
    else setStep((s) => (s - 1) as 1 | 2);
  };

  const copy = async () => {
    if (await copyText(prompt)) {
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2500);
    } else {
      setShowPrompt(true);
      toast.error(t("aiImport.copyFailed"));
    }
  };

  const title =
    flow === "paste"
      ? t("aiImport.pasteTitle")
      : step === 1
        ? t("aiImport.step1")
        : step === 2
          ? t("aiImport.step2")
          : t("aiImport.step3");

  return (
    <section aria-labelledby={headingId} className="space-y-5">
      <header className="flex items-start gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={back}
          aria-label={t("aiImport.back")}
          className="-ml-2 size-11 shrink-0 md:size-9"
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
        <div className="min-w-0 flex-1 pt-1">
          {flow === "ai" && (
            <p className="text-xs font-medium tracking-wide text-primary uppercase">
              {t("aiImport.entryTitle")} · {t("aiImport.stepOf", { step })}
            </p>
          )}
          <h3 id={headingId} className="text-lg leading-tight font-semibold">
            {title}
          </h3>
          {flow === "ai" && (
            <ol className="mt-2 flex gap-1.5" aria-hidden="true">
              {[1, 2, 3].map((n) => (
                <li key={n} className={cn("h-1.5 flex-1 rounded-full", n <= step ? "bg-primary" : "bg-muted")} />
              ))}
            </ol>
          )}
        </div>
      </header>

      {step === 1 && (
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-sm font-semibold">{t("aiImport.modeLabel")}</p>
            <div role="radiogroup" aria-label={t("aiImport.modeLabel")} className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["generate", "aiImport.modeGenerate", "aiImport.modeGenerateBody"],
                  ["convert", "aiImport.modeConvert", "aiImport.modeConvertBody"],
                ] as const
              ).map(([value, titleKey, bodyKey]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={mode === value}
                  onClick={() => setMode(value)}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    mode === value ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-background hover:bg-accent dark:bg-input/30"
                  )}
                >
                  <span className="block text-sm font-semibold">{t(titleKey)}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{t(bodyKey)}</span>
                </button>
              ))}
            </div>
          </div>

          {mode === "generate" && (
            <>
              <div className="space-y-2">
                <ChipGroup
                  label={t(`aiImport.countLabel.${kind}` as MessageKey)}
                  value={customCount ? null : count}
                  options={COUNTS.map((n) => ({ value: n, label: String(n) }))}
                  onChange={(n) => {
                    setCustomCount("");
                    setCount(n);
                  }}
                />
                <Input
                  type="number"
                  inputMode="numeric"
                  min={MIN_COUNT}
                  max={MAX_COUNT}
                  value={customCount}
                  placeholder={t("aiImport.countOther")}
                  aria-label={t("aiImport.countOther")}
                  onChange={(e) => {
                    setCustomCount(e.target.value);
                    const n = Number(e.target.value);
                    if (e.target.value && Number.isFinite(n)) setCount(clampCount(n));
                  }}
                  className="h-11 w-40 bg-background text-base md:h-9 md:text-sm"
                />
              </div>
              <ChipGroup
                label={t("aiImport.difficultyLabel")}
                value={difficulty}
                options={DIFFICULTIES.map((d) => ({ value: d, label: t(`aiImport.difficulty.${d}`) }))}
                onChange={setDifficulty}
              />
            </>
          )}

          <ChipGroup
            label={t("aiImport.languageLabel")}
            value={language}
            options={LANGUAGES.map((l) => ({ value: l, label: t(`aiImport.language.${l}`) }))}
            onChange={setLanguage}
          />

          <div className="space-y-2">
            <label htmlFor={`${headingId}-notes`} className="text-sm font-semibold">
              {t("aiImport.notesLabel")}
            </label>
            <Textarea
              id={`${headingId}-notes`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("aiImport.notesPlaceholder")}
              className="field-sizing-fixed h-28 resize-y bg-background"
            />
            <p className="text-xs text-muted-foreground">{t("aiImport.notesHint")}</p>
          </div>

          <Button type="button" className="h-12 w-full text-base" onClick={() => setStep(2)}>
            {t("aiImport.next")}
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <ol className="space-y-2">
            {(["aiImport.howTo1", "aiImport.howTo2", "aiImport.howTo3"] as const).map((key, i) => (
              <li key={key} className="flex items-start gap-3 text-sm">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                  {i + 1}
                </span>
                <span className="pt-0.5">{t(key)}</span>
              </li>
            ))}
          </ol>

          <Button
            type="button"
            onClick={() => void copy()}
            className={cn(
              "h-14 w-full text-base transition-colors",
              copied && "bg-emerald-600 text-white hover:bg-emerald-600/90"
            )}
          >
            {copied ? <Check className="size-5" aria-hidden="true" /> : <Copy className="size-5" aria-hidden="true" />}
            {copied ? t("aiImport.copied") : t("aiImport.copyPrompt")}
          </Button>
          <span aria-live="polite" className="sr-only">
            {copied ? t("aiImport.copiedLive") : ""}
          </span>

          <div className="space-y-2">
            <p className="text-sm font-semibold">{t("aiImport.openAi")}</p>
            <div className="grid grid-cols-3 gap-2">
              {AI_LINKS.map((ai) => (
                <a
                  key={ai.id}
                  href={ai.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center justify-center gap-1.5 rounded-md border bg-background px-2 text-sm font-medium transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 md:min-h-9 dark:bg-input/30"
                >
                  {ai.name}
                  <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>

          <p className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t("aiImport.longTip", { size: BATCH_SIZE })}
          </p>

          <div className="rounded-xl border">
            <button
              type="button"
              aria-expanded={showPrompt}
              aria-controls={promptId}
              onClick={() => setShowPrompt((s) => !s)}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              {showPrompt ? t("aiImport.hidePrompt") : t("aiImport.showPrompt")}
              <ChevronDown
                className={cn("size-4 text-muted-foreground transition-transform motion-reduce:transition-none", showPrompt && "rotate-180")}
                aria-hidden="true"
              />
            </button>
            {showPrompt && (
              <pre
                id={promptId}
                className="max-h-80 overflow-auto border-t bg-muted/40 p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap select-all"
              >
                {prompt}
              </pre>
            )}
          </div>

          <Button type="button" className="h-12 w-full text-base" variant={copied ? "default" : "outline"} onClick={() => setStep(3)}>
            {t("aiImport.next")}
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
      )}

      {step === 3 && <PasteStep kind={kind} source={flow} initialText={initialText} onImport={onImport} />}
    </section>
  );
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
