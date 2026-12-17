"use client";
import type React from "react";
import { useState, useEffect, useId } from "react";
import { ArrowLeft, FilePlus2, FileUp, ListPlus, Replace } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogError, DialogField, ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

export type ImportBehavior = "override" | "add" | "new";

interface ImportChoicesProps {
  /** True while an import is waiting for a choice: the dialog is open. */
  active: boolean;
  /** Called after the chosen import finished. */
  onDone: () => void;
  /** Drops the waiting import and closes the import. */
  onCancel: () => void;
  /** Drops the waiting import and goes back to picking a file. */
  onChooseAnother: () => void;
  /** The items being imported. Shared by the MCQ, Reading and Listening editors; only the count is used. */
  newMcqs: readonly unknown[];
  existingMcqCount: number;
  onConfirm: (behavior: ImportBehavior, newSetName?: string) => Promise<void> | void;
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
        "flex w-full min-h-16 items-start gap-3 rounded-xl border bg-background p-3 text-left transition-colors duration-150 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 dark:bg-input/30 dark:hover:bg-input/50",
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

export function ImportChoices({
  active,
  newMcqs,
  existingMcqCount,
  onConfirm,
  onDone,
  onCancel,
  onChooseAnother,
  itemLabel,
  formatCount,
}: ImportChoicesProps) {
  const t = useT();
  const [newSetName, setNewSetName] = useState("");
  const [step, setStep] = useState<"choose" | "name">("choose");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameId = useId();

  const count = (n: number) =>
    formatCount
      ? formatCount(n)
      : itemLabel
        ? `${n} ${n === 1 ? itemLabel.one : itemLabel.other}`
        : t("mcqEditor.questionCount", { count: n });

  // Start fresh each time a new import is waiting.
  useEffect(() => {
    if (active) {
      setNewSetName("");
      setStep("choose");
      setIsSubmitting(false);
      setError(null);
    }
  }, [active]);

  // Finishes only when the import succeeded. On failure the message shows here and
  // the dialog stays open so the user can retry.
  const runConfirm = async (behavior: ImportBehavior, name?: string) => {
    setIsSubmitting(true);
    setError(null);
    try {
      await onConfirm(behavior, name);
      onDone();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t("dialogs.importFailed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !newSetName.trim()) return;
    runConfirm("new", newSetName);
  };

  if (step === "name") {
    return (
      <ResponsiveDialog
        open={active}
        onOpenChange={(open) => !open && onCancel()}
        title={t("editorShared.newFileTitle")}
        description={t("editorShared.newFileBody")}
        icon={FilePlus2}
        pending={isSubmitting}
        onSubmit={handleCreate}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setStep("choose")} disabled={isSubmitting}>
              <ArrowLeft aria-hidden="true" />
              {t("common.back")}
            </Button>
            <Button
              type="submit"
              disabled={!newSetName.trim()}
              pending={isSubmitting}
              pendingText={t("editorShared.importing")}
            >
              {t("editorShared.createAndImport")}
            </Button>
          </>
        }
      >
        <DialogField id={nameId} label={t("editorShared.newFileName")}>
          <Input
            id={nameId}
            placeholder={t("editorShared.newFilePlaceholder")}
            value={newSetName}
            maxLength={200}
            autoComplete="off"
            disabled={isSubmitting}
            onChange={(e) => {
              setNewSetName(e.target.value);
              if (error) setError(null);
            }}
            className="h-11 text-base md:h-10 md:text-sm"
          />
        </DialogField>
        <DialogError>{error}</DialogError>
      </ResponsiveDialog>
    );
  }

  return (
    <ResponsiveDialog
      open={active}
      onOpenChange={(open) => !open && onCancel()}
      title={t("editorShared.importTitle", { items: count(newMcqs.length) })}
      description={t("editorShared.importBody", { items: count(existingMcqCount) })}
      icon={FileUp}
      pending={isSubmitting}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            {t("common.cancel")}
          </Button>
          <Button type="button" variant="secondary" onClick={onChooseAnother} disabled={isSubmitting}>
            {t("editorUi.chooseAnotherFile")}
          </Button>
        </>
      }
    >
      <div className="space-y-2" aria-busy={isSubmitting || undefined}>
        <ChoiceButton
          icon={ListPlus}
          title={t("editorShared.appendTitle")}
          description={t("editorShared.appendBody", { items: count(existingMcqCount + newMcqs.length) })}
          onClick={() => runConfirm("add")}
          disabled={isSubmitting}
        />
        <ChoiceButton
          icon={Replace}
          tone="destructive"
          title={t("editorShared.replaceTitle")}
          description={t("editorShared.replaceBody", { items: count(existingMcqCount) })}
          onClick={() => runConfirm("override")}
          disabled={isSubmitting}
        />
        <ChoiceButton
          icon={FilePlus2}
          title={t("editorShared.newFileTitle")}
          description={t("editorShared.newFileBody")}
          onClick={() => setStep("name")}
          disabled={isSubmitting}
        />
      </div>
      <DialogError>{error}</DialogError>
    </ResponsiveDialog>
  );
}
