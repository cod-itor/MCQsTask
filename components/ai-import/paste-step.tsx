"use client";

import { useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, ClipboardPaste, FileText, Loader2, Pencil, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";
import { formatErrorList, getPayloadSizeError, multilineToast } from "@/lib/editor-utils";
import { finalizeImport, formatRanges, itemsToFile, questionCount, type ImportKind } from "@/lib/import";
import { EXAMPLE_ANSWERS } from "@/lib/import/examples";
import { ImportPreview, type PreviewActions } from "./import-preview";
import { useImportDrafts } from "./use-import-drafts";

const TEXT_FILE = /\.(txt|md|markdown|json|csv)$/i;
const UNREADABLE_FILE = /\.(pdf|docx?|pptx?|xlsx?|odt|rtf|pages|key|png|jpe?g|gif|webp|heic)$/i;

interface PasteStepProps {
  kind: ImportKind;
  /** "ai": the AI's answer; "paste": the user's own questions. */
  source: "ai" | "paste";
  /** Text to start with (e.g. a .txt file dropped on the import panel). */
  initialText?: string;
  /** Receives the validated items as a JSON file for the editor's import path. */
  onImport: (file: File) => Promise<void> | void;
}

/**
 * Paste (in one or several parts), see a live preview, fix small problems, add.
 * Parsing is debounced and the list renders incrementally, so 1,000 items stay smooth.
 */
export function PasteStep({ kind, source, initialText, onImport }: PasteStepProps) {
  const t = useT();
  const d = useImportDrafts(kind, source, initialText);
  const [active, setActive] = useState(d.parts.length - 1);
  const [problemsOnly, setProblemsOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sizeError, setSizeError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const textareaId = useId();
  const helpId = useId();

  const countKey = `aiImport.count.${kind}` as MessageKey;
  const count = (n: number) => t(countKey, { count: n });
  const total = d.entries.length;
  const readyCount = d.ready.length;
  const needFix = total - readyCount;
  const hasText = d.parts.some((p) => p.trim() !== "");

  const actions: PreviewActions = useMemo(
    () => ({
      remove: d.remove,
      setMcqAnswer: d.setMcqAnswer,
      setReadingAnswer: d.setReadingAnswer,
      removeReadingQuestion: d.removeReadingQuestion,
    }),
    [d.remove, d.setMcqAnswer, d.setReadingAnswer, d.removeReadingQuestion]
  );

  const setPart = (i: number, text: string) => {
    setSizeError(null);
    d.setParts((prev) => prev.map((p, j) => (j === i ? text : p)));
  };

  const addPart = (text = "") => {
    d.setParts((prev) => {
      // Reuse an empty last part instead of stacking empty boxes.
      if (prev[prev.length - 1]?.trim() === "") {
        setActive(prev.length - 1);
        return text ? [...prev.slice(0, -1), text] : prev;
      }
      setActive(prev.length);
      return [...prev, text];
    });
    requestAnimationFrame(() => document.getElementById(textareaId)?.focus());
  };

  const removePart = (i: number) => {
    d.setParts((prev) => {
      const next = prev.filter((_, j) => j !== i);
      return next.length > 0 ? next : [""];
    });
    setActive((a) => Math.max(0, a >= i ? a - 1 : a));
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (UNREADABLE_FILE.test(file.name) || (!TEXT_FILE.test(file.name) && !file.type.startsWith("text/"))) {
      toast.error(t("aiImport.unsupportedFile"));
      return;
    }
    try {
      const text = await file.text();
      addPart(text);
      toast.success(t("aiImport.fileRead", { name: file.name }));
    } catch {
      toast.error(t("aiImport.fileReadFailed"));
    }
  };

  const submit = async () => {
    if (busy) return;
    const result = finalizeImport(kind, d.ready.map((e) => e.draft), t);
    if (result.items.length === 0) {
      toast.error(t("aiImport.nothingReady"));
      return;
    }
    if (result.errors.length > 0) {
      toast.error(t("aiImport.importFailed"), { description: formatErrorList(result.errors, undefined, t), ...multilineToast });
      return;
    }
    const tooBig = getPayloadSizeError(result.items, t("aiImport.splitHint"), t);
    if (tooBig) {
      setSizeError(tooBig);
      toast.error(tooBig);
      return;
    }
    setBusy(true);
    try {
      await onImport(itemsToFile(result.items));
      d.clearStored();
    } finally {
      setBusy(false);
    }
  };

  const warnings = d.result.warnings.filter((w) => w !== "empty");
  const { gaps, duplicates } = d.result.numbering;
  const label = source === "ai" ? t("aiImport.pasteLabel.ai") : t("aiImport.pasteLabel.paste");
  const activeIndex = Math.min(active, d.parts.length - 1);
  const addLabel = t("aiImport.addItems", { items: count(readyCount) });

  return (
    <div className="space-y-4">
      {/* Earlier parts, folded to one line each */}
      {d.parts.length > 1 && (
        <ul className="space-y-1.5">
          {d.parts.map((part, i) =>
            i === activeIndex ? null : (
              <li key={i} className="flex items-center gap-2 rounded-lg border bg-muted/40 py-1 pr-1 pl-3 text-sm">
                <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="font-medium">{t("aiImport.partLabel", { n: i + 1 })}</span>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {d.result.perPart.length > 0 && part.trim() ? `· ${count(partCount(d.parts, d.result.perPart, i))}` : ""}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-10 md:size-8"
                  aria-label={t("aiImport.editPart", { n: i + 1 })}
                  onClick={() => setActive(i)}
                >
                  <Pencil aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-10 text-muted-foreground hover:text-destructive md:size-8"
                  aria-label={t("aiImport.removePart", { n: i + 1 })}
                  onClick={() => removePart(i)}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            )
          )}
        </ul>
      )}

      <div className="space-y-2">
        <div className="flex items-end justify-between gap-2">
          <label htmlFor={textareaId} className="text-sm font-semibold">
            {label}
            {d.parts.length > 1 && (
              <span className="font-normal text-muted-foreground"> · {t("aiImport.partLabel", { n: activeIndex + 1 })}</span>
            )}
          </label>
          {d.parsing && hasText && <Loader2 className="size-4 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />}
        </div>
        <Textarea
          id={textareaId}
          aria-describedby={helpId}
          value={d.parts[activeIndex] ?? ""}
          onChange={(e) => setPart(activeIndex, e.target.value)}
          placeholder={EXAMPLE_ANSWERS[kind].split("\n").slice(0, 7).join("\n")}
          spellCheck={false}
          className="field-sizing-fixed h-56 resize-y bg-background font-mono text-sm leading-relaxed sm:h-64 md:text-sm"
        />
        <p id={helpId} className="text-xs text-muted-foreground">
          {t("aiImport.pasteHelp")}
        </p>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Button type="button" variant="outline" className="h-11 md:h-9" onClick={() => addPart()} disabled={!d.parts[activeIndex]?.trim()}>
            <Plus aria-hidden="true" />
            {t("aiImport.addPart")}
          </Button>
          <Button type="button" variant="outline" className="h-11 md:h-9" onClick={() => fileRef.current?.click()}>
            <Upload aria-hidden="true" />
            <span className="truncate">{t("aiImport.uploadText")}</span>
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,.markdown,.json,.csv,text/plain,text/markdown,application/json"
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              void readFile(file);
            }}
          />
        </div>
        <p className="text-xs text-muted-foreground">{t("aiImport.fileHint")}</p>
      </div>

      {!hasText ? (
        <div className="rounded-xl border border-dashed p-4">
          <div className="mb-2 flex items-center gap-2">
            <ClipboardPaste className="size-5 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">{t("aiImport.emptyTitle")}</p>
          </div>
          <p className="mb-2 text-sm text-muted-foreground">{t("aiImport.emptyBody")}</p>
          <pre className="mb-3 overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
            {EXAMPLE_ANSWERS[kind].split("\n").slice(0, 8).join("\n")}
          </pre>
          <Button type="button" variant="secondary" className="h-11 w-full sm:w-auto md:h-9" onClick={() => setPart(activeIndex, EXAMPLE_ANSWERS[kind])}>
            <Sparkles aria-hidden="true" />
            {t("aiImport.loadExample")}
          </Button>
        </div>
      ) : (
        <section aria-label={t("aiImport.detected", { items: count(total) })} className="space-y-3">
          {/* Summary */}
          <div className="sticky top-0 z-10 -mx-4 space-y-2 border-y bg-background/95 px-4 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-background/80">
            <p className="text-sm" aria-live="polite">
              <span className="font-semibold">{t("aiImport.detected", { items: count(total) })}</span>
              {kind === "reading" && total > 0 && (
                <span className="text-muted-foreground">
                  {" "}
                  ({t("aiImport.count.mcq", { count: questionCount(kind, d.entries.map((e) => e.draft)) })})
                </span>
              )}
              {total > 0 && (
                <>
                  <span className="text-muted-foreground"> · </span>
                  <span className="text-emerald-700 dark:text-emerald-400">{t("aiImport.readyCount", { count: readyCount })}</span>
                  {needFix > 0 && (
                    <>
                      <span className="text-muted-foreground"> · </span>
                      <span className="font-medium text-amber-700 dark:text-amber-400">{t("aiImport.needAttention", { count: needFix })}</span>
                    </>
                  )}
                </>
              )}
            </p>
            {needFix > 0 && (
              <label className="flex min-h-10 items-center gap-2 text-sm md:min-h-0">
                <Switch checked={problemsOnly} onCheckedChange={setProblemsOnly} />
                {t("aiImport.problemsOnly")}
              </label>
            )}
          </div>

          {/* Warnings */}
          {(warnings.length > 0 || gaps.length > 0 || duplicates.length > 0 || d.duplicateCount > 0) && (
            <div className="space-y-2">
              {warnings.map((w) => (
                <Notice key={w} tone={w === "jsonRepaired" ? "info" : "warn"}>
                  {t(`aiImport.warn.${w}` as MessageKey)}
                </Notice>
              ))}
              {gaps.length > 0 && <Notice tone="warn">{t("aiImport.gaps", { ranges: formatRanges(gaps) })}</Notice>}
              {duplicates.length > 0 && d.duplicateCount === 0 && (
                <Notice tone="warn">{t("aiImport.dupNumbers", { numbers: duplicates.slice(0, 8).join(", ") })}</Notice>
              )}
              {d.duplicateCount > 0 && (
                <Notice tone="warn">
                  <span>{t("aiImport.duplicates", { count: d.duplicateCount })}</span>{" "}
                  <Button type="button" variant="link" className="h-auto p-0 font-semibold" onClick={d.removeRepeats}>
                    {t("aiImport.removeDuplicates")}
                  </Button>
                </Notice>
              )}
            </div>
          )}

          {total > 0 && (
            <ImportPreview kind={kind} entries={d.entries} actions={actions} problemsOnly={problemsOnly && needFix > 0} />
          )}
        </section>
      )}

      {/* Add */}
      {hasText && total > 0 && (
        <div className="sticky bottom-0 z-10 -mx-4 space-y-1.5 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {sizeError && <Notice tone="error">{sizeError}</Notice>}
          {needFix > 0 && <p className="text-xs text-muted-foreground">{t("aiImport.skipNote", { count: needFix })}</p>}
          <Button
            type="button"
            className="h-12 w-full text-base"
            disabled={readyCount === 0}
            onClick={() => void submit()}
            pending={busy}
            pendingText={addLabel}
          >
            {addLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Items found in part i (perPart only counts non-empty parts). */
function partCount(parts: string[], perPart: number[], i: number): number {
  let filled = -1;
  for (let j = 0; j <= i; j++) if (parts[j].trim()) filled++;
  return perPart[filled] ?? 0;
}

function Notice({ tone, children }: { tone: "warn" | "info" | "error"; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={cn(
        "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm",
        tone === "warn" && "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200",
        tone === "info" && "bg-muted/50 text-muted-foreground",
        tone === "error" && "border-destructive/40 bg-destructive/10 text-destructive dark:text-red-300"
      )}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
