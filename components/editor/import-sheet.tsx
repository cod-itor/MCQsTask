"use client";

import type React from "react";
import { useId, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { FileUp, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ImportFormatHelp } from "@/components/how-to-import-modal";
import { ImportChoices, type ImportBehavior } from "@/components/MCQEditorPage/import-behavior-modal";
import { ImportStartChoices, kindForCategory, type ImportFlow } from "@/components/ai-import/start-choices";

// The flows (parser, checks, preview) load only when the user opens one.
const CreateWithAI = dynamic(() => import("@/components/ai-import/create-with-ai").then((m) => m.CreateWithAI), {
  ssr: false,
  loading: () => (
    <div className="flex justify-center py-10">
      <Loader2 className="size-6 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
    </div>
  ),
});
import { fileKind, ACCEPT_FILES, type FileKind } from "@/lib/import/extract";
import type { MessageKey } from "@/lib/i18n/translate";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

interface ImportSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: "mcq" | "reading" | "Audio Flashcard";
  /** Reads and checks the file. The page either imports it right away or sets `pendingItems`. */
  onFile: (file: File) => Promise<void> | void;
  /** Items read from the file, waiting for a choice (replace, add, or new file). */
  pendingItems: readonly unknown[];
  existingCount: number;
  formatCount?: (n: number) => string;
  onConfirm: (behavior: ImportBehavior, newSetName?: string) => Promise<void> | void;
  onDiscardPending: () => void;
  /** Open straight into "Create with AI" or "Paste your questions" (default: the choices). */
  initialFlow?: ImportFlow;
}


const REFUSED_MESSAGE: Partial<Record<FileKind, MessageKey>> = {
  doc: "aiImport.file.oldDoc",
  xls: "aiImport.file.oldXls",
  ppt: "aiImport.file.oldPpt",
  apple: "aiImport.file.apple",
  image: "aiImport.file.image",
  unsupported: "aiImport.file.unsupported",
};

/** True when a .json file is already in the app's own format (imported directly, as before). */
async function isAppJson(file: File, kind: "mcq" | "reading" | "listening"): Promise<boolean> {
  try {
    const data = JSON.parse(await file.text());
    const first = Array.isArray(data) ? data[0] : null;
    if (!first || typeof first !== "object") return false;
    if (kind === "reading") return ("header" in first || "title" in first) && "content" in first && Array.isArray(first.questions);
    if (kind === "listening") return ("q" in first || "word" in first) && !("opts" in first || "options" in first);
    return ("q" in first || "question" in first) && Array.isArray(first.opts ?? first.options);
  } catch {
    return false;
  }
}

/**
 * One panel for importing: create with AI, paste questions, or drop a JSON file (with
 * the expected format right there). When the items need a choice (add, replace or new
 * file), that choice opens as a dialog over the panel; the panel keeps what you pasted.
 */
export function ImportSheet({
  open,
  onOpenChange,
  category,
  onFile,
  pendingItems,
  existingCount,
  formatCount,
  onConfirm,
  onDiscardPending,
  initialFlow,
}: ImportSheetProps) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const hintId = useId();
  const hasPending = pendingItems.length > 0;
  const [flow, setFlow] = useState<{ type: ImportFlow; text?: string; file?: File } | null>(
    open && initialFlow ? { type: initialFlow } : null
  );

  // Each time the panel opens, start from the choices (or the requested flow).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setFlow(initialFlow ? { type: initialFlow } : null);
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const kind = fileKind(file);
    // Files that can't be read here get a specific, actionable message.
    const refused = REFUSED_MESSAGE[kind];
    if (refused) {
      toast.error(t(refused));
      return;
    }
    // JSON in the app's own format keeps the direct import; everything else (documents,
    // spreadsheets, slides, other JSON shapes) is read on this device into the preview.
    if (kind !== "json" || !(await isAppJson(file, kindForCategory(category)))) {
      setFlow({ type: "paste", file });
      return;
    }
    setReading(true);
    try {
      await onFile(file);
    } finally {
      setReading(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void handleFile(e.dataTransfer.files?.[0]);
  };

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next && hasPending) onDiscardPending();
          onOpenChange(next);
        }}
      >
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto overscroll-contain p-0 sm:max-w-lg">
          <SheetHeader className="border-b p-4 pr-12">
            <SheetTitle>{t("editorUi.importTitle")}</SheetTitle>
            <SheetDescription>{t("editorUi.importDescription")}</SheetDescription>
          </SheetHeader>

          <div className="space-y-6 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {/* Stays mounted while the choices dialog is open, so "Choose another file" returns to the pasted text. */}
            {flow ? (
              <CreateWithAI
                key={flow.type}
                kind={kindForCategory(category)}
                flow={flow.type}
                initialText={flow.text}
                initialFile={flow.file}
                onSwitchFlow={(type) => setFlow({ type })}
                onImport={(file) => handleFile(file)}
                onExit={() => setFlow(null)}
              />
            ) : (
              <>
                <ImportStartChoices onChoose={(type) => setFlow({ type })} />
                <p className="text-sm font-semibold text-muted-foreground">{t("aiImport.orFile")}</p>
                <input
                  ref={inputRef}
                  type="file"
                  accept={ACCEPT_FILES}
                  className="hidden"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    // Reset so choosing the same file again still triggers an import.
                    e.target.value = "";
                    void handleFile(file);
                  }}
                />
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  className={cn(
                    "flex flex-col items-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
                    dragging ? "border-primary bg-primary/5" : "border-border bg-muted/30"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="mb-3 flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary"
                  >
                    {reading ? (
                      <Loader2 className="size-6 animate-spin motion-reduce:animate-none" />
                    ) : (
                      <FileUp className="size-6" />
                    )}
                  </span>
                  <p id={hintId} className="font-medium">
                    {dragging ? t("editorUi.dropActive") : t("editorUi.dropHere")}
                  </p>
                  <p className="mt-1 mb-4 text-sm text-muted-foreground">{t("editorUi.dropOr")}</p>
                  <Button
                    onClick={() => inputRef.current?.click()}
                    aria-describedby={hintId}
                    pending={reading}
                    pendingText={t("editorUi.readingFile")}
                    className="h-11 lg:h-9"
                  >
                    <Upload aria-hidden="true" />
                    {t("editorUi.chooseFile")}
                  </Button>
                </div>

                <section aria-labelledby={`${hintId}-format`}>
                  <h3 id={`${hintId}-format`} className="text-sm font-semibold">
                    {t("editorUi.formatHeading")}
                  </h3>
                  <ImportFormatHelp category={category} />
                </section>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Add, replace or new file: a dialog over the panel. */}
      <ImportChoices
        active={open && hasPending}
        newMcqs={pendingItems}
        existingMcqCount={existingCount}
        onConfirm={onConfirm}
        formatCount={formatCount}
        onDone={() => onOpenChange(false)}
        onCancel={() => {
          onDiscardPending();
          onOpenChange(false);
        }}
        onChooseAnother={onDiscardPending}
      />
    </>
  );
}
