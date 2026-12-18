"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, ClipboardPaste, FileText, Info, Loader2, Pencil, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";
import { formatErrorList, getPayloadSizeError, multilineToast } from "@/lib/editor-utils";
import { finalizeImport, itemsToFile, questionCount, type ImportKind } from "@/lib/import";
import { documentChecks, type DocumentCheck } from "@/lib/import/checks";
import { ACCEPT_FILES, extractFile, type ExtractFailure, type ExtractNote } from "@/lib/import/extract";
import { EXAMPLE_ANSWERS } from "@/lib/import/examples";
import { ImportPreview, type PreviewActions } from "./import-preview";
import { useImportDrafts } from "./use-import-drafts";

/** Where a part's text came from (for the title / file-name count check and scanned pages). */
interface PartSource {
  name?: string;
  emptyPages?: number;
  notes?: ExtractNote[];
}

interface PasteStepProps {
  kind: ImportKind;
  /** "ai": the AI's answer; "paste": the user's own questions. */
  source: "ai" | "paste";
  /** Text to start with (e.g. a .txt file dropped on the import panel). */
  initialText?: string;
  /** A PDF, Word, text or JSON file to read first (e.g. dropped on the import panel). */
  initialFile?: File;
  /** Switches to "Create with AI" (offered when a PDF is a scan). */
  onUseAi?: () => void;
  /** Receives the validated items as a JSON file for the editor's import path. */
  onImport: (file: File) => Promise<void> | void;
}

/**
 * Paste (in one or several parts), see a live preview, fix small problems, add.
 * Parsing is debounced and the list renders incrementally, so 1,000 items stay smooth.
 */
export function PasteStep({ kind, source, initialText, initialFile, onImport, onUseAi }: PasteStepProps) {
  const t = useT();
  const d = useImportDrafts(kind, source, initialText, Boolean(initialFile));
  const [active, setActive] = useState(d.parts.length - 1);
  const [problemsOnly, setProblemsOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sizeError, setSizeError] = useState<string | null>(null);
  const [partSources, setPartSources] = useState<(PartSource | undefined)[]>([]);
  const [reading, setReading] = useState<{ name: string; page?: number; pages?: number } | null>(null);
  const [fileError, setFileError] = useState<{ reason: ExtractFailure; detail?: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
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

  const addPart = (text = "", from?: PartSource) => {
    d.setParts((prev) => {
      // Reuse an empty last part instead of stacking empty boxes.
      const reuse = prev[prev.length - 1]?.trim() === "";
      const index = reuse ? prev.length - 1 : prev.length;
      setActive(index);
      setPartSources((sources) => {
        const next = [...sources];
        next[index] = from;
        return next;
      });
      if (reuse) return text ? [...prev.slice(0, -1), text] : prev;
      return [...prev, text];
    });
    requestAnimationFrame(() => document.getElementById(textareaId)?.focus());
  };

  const removePart = (i: number) => {
    d.setParts((prev) => {
      const next = prev.filter((_, j) => j !== i);
      return next.length > 0 ? next : [""];
    });
    setPartSources((sources) => sources.filter((_, j) => j !== i));
    setActive((a) => Math.max(0, a >= i ? a - 1 : a));
  };

  /** Reads a PDF, Word, text or JSON file on this device (never uploaded) into a new part. */
  const readFile = async (file: File | undefined) => {
    if (!file || abortRef.current) return;
    setFileError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setReading({ name: file.name });
    try {
      const result = await extractFile(file, {
        signal: controller.signal,
        onProgress: (p) => setReading({ name: file.name, ...p }),
        importKind: kind,
      });
      if (!result.ok) {
        if (result.reason !== "cancelled") setFileError({ reason: result.reason, detail: result.detail });
        return;
      }
      addPart(result.text, { name: file.name, emptyPages: result.emptyPages, notes: result.notes });
      toast.success(t("aiImport.fileRead", { name: file.name }));
    } finally {
      abortRef.current = null;
      setReading(null);
    }
  };

  // A file dropped on the import panel is read once, when this step opens.
  const startedRef = useRef(false);
  useEffect(() => {
    if (!initialFile || startedRef.current) return;
    startedRef.current = true;
    void readFile(initialFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  // Stop reading when the panel closes.
  useEffect(() => () => abortRef.current?.abort(), []);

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
  const checks = useMemo(
    () =>
      documentChecks(
        kind,
        d.entries.map((e) => e.draft),
        d.parts.map((text, i) => ({ text, ...partSources[i] })).filter((p) => p.text.trim() !== ""),
        d.result.skipped
      ),
    [kind, d.entries, d.parts, partSources, d.result.skipped]
  );
  const checkText = (c: DocumentCheck): string => {
    const p = c.params;
    switch (c.code) {
      case "gaps":
        return source === "ai" ? t("aiImport.gaps", { ranges: p.ranges }) : t("aiImport.check.gaps", { ranges: p.ranges });
      case "repeatedNumbers":
        return t("aiImport.check.repeatedNumbers", { numbers: p.numbers, count: p.count });
      case "exactRepeats":
        return t("aiImport.duplicates", { count: p.count });
      case "expectedCount":
        return t(p.where === "title" ? "aiImport.check.titleCount" : "aiImport.check.fileNameCount", {
          expected: p.expected,
          found: p.found,
        });
      case "answerBias":
        return t("aiImport.check.answerBias", { percent: p.percent, letter: p.letter, setting: t("practice.mixOptions") });
      case "noExplanations":
        return t("aiImport.check.noExplanations");
      case "emptyPages":
        return t("aiImport.check.emptyPages", { count: p.count });
      case "missingAnswers":
        return t("aiImport.check.missingAnswers", { count: p.count });
      case "multipleAnswers":
        return t("aiImport.check.multipleAnswers", { count: p.count });
      case "notMcq":
        return t("aiImport.check.notMcq", { count: p.count, numbers: p.numbers });
      case "needsPicture":
        return t("aiImport.check.needsPicture", { count: p.count, numbers: p.numbers });
      case "sharedStem":
        return t("aiImport.check.sharedStem", { count: p.count });
      case "keepOrder":
        return t("aiImport.check.keepOrder", { count: p.count, setting: t("practice.mixOptions") });
      case "trueFalse":
        return t("aiImport.check.trueFalse", { count: p.count });
      case "brokenKhmer":
        return t("aiImport.check.brokenKhmer");
      case "legacyKhmerText":
        return t("aiImport.check.legacyKhmerText");
      case "legacyKhmerPart":
        return t("aiImport.check.legacyKhmerPart", { font: p.font });
      case "twoColumns":
        return t("aiImport.check.twoColumns", { count: p.count });
      case "uncertainColumns":
        return t("aiImport.check.uncertainColumns", { count: p.count });
      case "rotatedPages":
        return t("aiImport.check.rotatedPages", { count: p.count });
      case "encodingFallback":
        return t("aiImport.check.encodingFallback");
      case "headerGuessed":
        return t("aiImport.check.headerGuessed");
      case "sheets":
        return t("aiImport.check.sheets", { count: p.count });
      default:
        return "";
    }
  };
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
          <Button
            type="button"
            variant="outline"
            className="h-11 md:h-9"
            onClick={() => fileRef.current?.click()}
            disabled={Boolean(reading)}
          >
            <Upload aria-hidden="true" />
            <span className="truncate">{t("aiImport.uploadText")}</span>
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT_FILES}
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
        {reading && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-lg border bg-muted/40 px-3 py-2 text-sm"
          >
            <Loader2 className="size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{reading.name}</p>
              <p className="text-muted-foreground">
                {reading.pages
                  ? t("aiImport.file.readingPage", { page: reading.page ?? 1, pages: reading.pages })
                  : t("aiImport.file.reading")}
              </p>
            </div>
            <Button type="button" variant="ghost" className="h-10 shrink-0 md:h-8" onClick={() => abortRef.current?.abort()}>
              {t("common.cancel")}
            </Button>
          </div>
        )}
        {fileError && (
          <Notice tone="error">
            <p>{t(`aiImport.file.${fileError.reason}` as MessageKey, { font: fileError.detail ?? "Limon" })}</p>
            {["scanned", "image", "legacyKhmer"].includes(fileError.reason) && onUseAi && (
              <Button type="button" variant="link" className="mt-1 h-auto p-0 font-semibold" onClick={onUseAi}>
                <Sparkles aria-hidden="true" />
                {t("aiImport.entryTitle")}
              </Button>
            )}
          </Notice>
        )}
      </div>

      {!hasText ? (
        reading ? null : (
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
        )
      ) : (
        <section
          aria-label={t("aiImport.detected", { items: count(total) })}
          aria-busy={d.parsing || undefined}
          className="space-y-3"
        >
          {/* Summary */}
          <div className="sticky top-0 z-10 -mx-4 space-y-2 border-y bg-background/95 px-4 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-background/80">
            <p className="text-sm" aria-live="polite">
              <span className="font-semibold">
                {d.parsing && total === 0 ? t("aiImport.parsing") : t("aiImport.detected", { items: count(total) })}
              </span>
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
          {(warnings.length > 0 || checks.length > 0) && (
            <div className="space-y-2">
              {warnings.map((w) => (
                <Notice key={w} tone={w === "jsonRepaired" ? "info" : "warn"}>
                  {t(`aiImport.warn.${w}` as MessageKey)}
                </Notice>
              ))}
              {checks.map((c) => (
                <Notice key={c.code} tone={c.tone}>
                  <span>{checkText(c)}</span>
                  {c.code === "exactRepeats" && (
                    <>
                      {" "}
                      <Button type="button" variant="link" className="h-auto p-0 font-semibold" onClick={d.removeRepeats}>
                        {t("aiImport.removeDuplicates")}
                      </Button>
                    </>
                  )}
                </Notice>
              ))}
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
      {tone === "info" ? (
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      ) : (
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      )}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
