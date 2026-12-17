"use client";

import type React from "react";
import { useId, useRef, useState } from "react";
import { FileUp, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ImportFormatHelp } from "@/components/how-to-import-modal";
import { ImportChoices, type ImportBehavior } from "@/components/MCQEditorPage/import-behavior-modal";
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
}

const isJsonFile = (file: File) =>
  file.name.toLowerCase().endsWith(".json") || file.type === "application/json";

/**
 * One panel for importing: drop or choose a JSON file, see the expected format
 * right there, then choose how to add it — no dialogs stacked on dialogs.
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
}: ImportSheetProps) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const hintId = useId();
  const hasPending = pendingItems.length > 0;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!isJsonFile(file)) {
      toast.error(t("editorUi.onlyJson"));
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

        <div className="space-y-6 p-4">
          {hasPending ? (
            <ImportChoices
              active={hasPending}
              newMcqs={pendingItems}
              existingMcqCount={existingCount}
              onConfirm={onConfirm}
              formatCount={formatCount}
              onDone={() => onOpenChange(false)}
              onCancel={onDiscardPending}
            />
          ) : (
            <>
              <input
                ref={inputRef}
                type="file"
                accept=".json,application/json"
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
                  className="h-11 md:h-9"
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
  );
}
