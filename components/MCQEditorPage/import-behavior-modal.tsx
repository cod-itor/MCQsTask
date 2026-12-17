"use client";
import type React from "react";
import { useState, useEffect, useId } from "react";
import { FilePlus2, ListPlus, Replace } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

type ImportBehavior = "override" | "add" | "new";

interface ImportBehaviorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The items being imported. Shared by the MCQ, Reading and Listening editors; only the count is used. */
  newMcqs: readonly unknown[];
  existingMcqCount: number;
  onConfirm: (behavior: ImportBehavior, newSetName?: string) => Promise<void> | void;
  darkMode: boolean;
  /** What the items are called in the text, e.g. { one: "passage", other: "passages" }. */
  itemLabel?: { one: string; other: string };
  /**
   * Formats "3 passages" for the text. Takes priority over `itemLabel`; pass e.g.
   * `(n) => t("…Count", { count: n })` so the count is translated. Defaults to MCQ questions.
   */
  formatCount?: (n: number) => string;
}

/** One of the three import choices: a large button with a title and a short explanation. */
function ChoiceButton({
  icon: Icon,
  title,
  description,
  onClick,
  disabled,
  tone = "default",
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "destructive";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex w-full min-h-11 items-start gap-3 rounded-lg border bg-background p-3 text-left transition-colors duration-150 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 dark:bg-input/30 dark:hover:bg-input/50",
        tone === "destructive" && "hover:border-destructive/40 hover:bg-destructive/5 dark:hover:bg-destructive/10"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg",
          tone === "destructive"
            ? "bg-destructive/10 text-destructive dark:text-red-400"
            : "bg-primary/10 text-primary dark:text-blue-400"
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        <span className="mt-0.5 block text-sm text-pretty text-muted-foreground">{description}</span>
      </span>
    </button>
  );
}

export function ImportBehaviorModal({
  open,
  onOpenChange,
  newMcqs,
  existingMcqCount,
  onConfirm,
  itemLabel,
  formatCount,
}: ImportBehaviorModalProps) {
  const t = useT();
  const [newSetName, setNewSetName] = useState("");
  const [showNewInput, setShowNewInput] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const nameId = useId();

  const count = (n: number) =>
    formatCount
      ? formatCount(n)
      : itemLabel
        ? `${n} ${n === 1 ? itemLabel.one : itemLabel.other}`
        : t("mcqEditor.questionCount", { count: n });

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setNewSetName("");
      setShowNewInput(false);
      setIsSubmitting(false);
    }
  }, [open]);

  // Closes the dialog only when the import succeeded. On failure the caller has
  // already shown an error, and the dialog stays open so the user can retry.
  const runConfirm = async (behavior: ImportBehavior, name?: string) => {
    setIsSubmitting(true);
    try {
      await onConfirm(behavior, name);
      onOpenChange(false);
    } catch {
      // Error already reported by onConfirm.
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !newSetName.trim()) return;
    runConfirm("new", newSetName);
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-h-[90vh] overflow-y-auto overscroll-contain supports-[height:100dvh]:max-h-[90dvh]">
        <AlertDialogHeader>
          <AlertDialogTitle>{t("editorShared.importTitle", { items: count(newMcqs.length) })}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("editorShared.importBody", { items: count(existingMcqCount) })}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-2">
          <ChoiceButton
            icon={Replace}
            tone="destructive"
            title={t("editorShared.replaceTitle")}
            description={t("editorShared.replaceBody", { items: count(existingMcqCount) })}
            onClick={() => runConfirm("override")}
            disabled={isSubmitting}
          />
          <ChoiceButton
            icon={ListPlus}
            title={t("editorShared.appendTitle")}
            description={t("editorShared.appendBody", { items: count(existingMcqCount + newMcqs.length) })}
            onClick={() => runConfirm("add")}
            disabled={isSubmitting}
          />

          {!showNewInput ? (
            <ChoiceButton
              icon={FilePlus2}
              title={t("editorShared.newFileTitle")}
              description={t("editorShared.newFileBody")}
              onClick={() => setShowNewInput(true)}
              disabled={isSubmitting}
            />
          ) : (
            <form
              onSubmit={handleCreate}
              className="space-y-3 rounded-lg border bg-muted/50 p-3 animate-in fade-in duration-200 motion-reduce:animate-none"
            >
              <div className="space-y-2">
                <Label htmlFor={nameId}>{t("editorShared.newFileName")}</Label>
                <Input
                  id={nameId}
                  placeholder={t("editorShared.newFilePlaceholder")}
                  value={newSetName}
                  onChange={(e) => setNewSetName(e.target.value)}
                  className="h-11 bg-background text-base md:h-9 md:text-sm"
                  autoFocus
                />
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button
                  type="button"
                  onClick={() => setShowNewInput(false)}
                  variant="ghost"
                  disabled={isSubmitting}
                  className="h-11 flex-1 md:h-9"
                >
                  {t("common.back")}
                </Button>
                <Button
                  type="submit"
                  disabled={!newSetName.trim()}
                  pending={isSubmitting}
                  pendingText={t("editorShared.importing")}
                  className="h-11 flex-1 md:h-9"
                >
                  {t("editorShared.createAndImport")}
                </Button>
              </div>
            </form>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting} className="h-11 md:h-9">
            {t("common.cancel")}
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
