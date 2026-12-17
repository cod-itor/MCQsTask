"use client";

import type React from "react";
import { useEffect, useId, useRef, useState } from "react";
import { BookOpen, FilePlus2, Headphones, ListChecks, Pencil, Sparkles, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogError, DialogField, ResponsiveDialog, type DialogTone } from "@/components/ui/responsive-dialog";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";
import { cn } from "@/lib/utils";
import { useSetActions, type SetCategory } from "./use-set-actions";

/** Per file type: icon, colours and names. Shared by the library and its dialogs. */
export const SET_TYPES: {
  category: SetCategory;
  tone: DialogTone;
  label: MessageKey;
  count: MessageKey;
  icon: React.ElementType;
  /** Icon tile. */
  chip: string;
  /** Selected state of the type picker. */
  selected: string;
  /** Solid button. */
  button: string;
}[] = [
  {
    category: "mcq",
    tone: "mcq",
    label: "library.tabMcq",
    count: "sets.questionCount",
    icon: ListChecks,
    chip: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
    selected: "border-blue-500 bg-blue-500/5 ring-1 ring-blue-500/40",
    button: "bg-blue-600 text-white hover:bg-blue-700",
  },
  {
    category: "reading",
    tone: "reading",
    label: "library.tabReading",
    count: "sets.passageCount",
    icon: BookOpen,
    chip: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
    selected: "border-emerald-600 bg-emerald-500/5 ring-1 ring-emerald-600/40",
    button: "bg-emerald-700 text-white hover:bg-emerald-800",
  },
  {
    category: "Audio Flashcard",
    tone: "listening",
    label: "library.tabListening",
    count: "sets.wordCount",
    icon: Headphones,
    chip: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
    selected: "border-violet-500 bg-violet-500/5 ring-1 ring-violet-500/40",
    button: "bg-violet-600 text-white hover:bg-violet-700",
  },
];

export const setType = (category: SetCategory) => SET_TYPES.find((type) => type.category === category) ?? SET_TYPES[0];

interface NameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  icon?: React.ElementType;
  tone?: DialogTone;
  label: string;
  /** Pre-filled name (rename). */
  initialValue?: string;
  placeholder?: string;
  /** "rename": the primary button stays off until the name changed and isn't empty. */
  mode: "create" | "rename";
  submitLabel: string;
  pendingLabel: string;
  /** Checks the trimmed name; returns a message to show under the field. */
  validate?: (name: string) => string | null;
  /** Saves; resolves to an error message to show in the dialog, or null when it worked. */
  onSubmit: (name: string) => Promise<string | null>;
  /** Extra fields above the name (e.g. a type picker). */
  children?: React.ReactNode;
}

/** Name something: create or rename a file or a subject. */
export function NameDialog({
  open,
  onOpenChange,
  title,
  description,
  icon,
  tone,
  label,
  initialValue = "",
  placeholder,
  mode,
  submitLabel,
  pendingLabel,
  validate,
  onSubmit,
  children,
}: NameDialogProps) {
  const t = useT();
  const id = useId();
  const [value, setValue] = useState(initialValue);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Start fresh every time it opens.
  useEffect(() => {
    if (open) {
      setValue(initialValue);
      setFieldError(null);
      setFormError(null);
      setPending(false);
    }
  }, [open, initialValue]);

  const trimmed = value.trim();
  const unchanged = mode === "rename" && (trimmed === "" || trimmed === initialValue.trim());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending || unchanged) return;
    const invalid = mode === "rename" && !trimmed ? t("dialogs.nameRequired") : (validate?.(trimmed) ?? null);
    if (invalid) {
      setFieldError(invalid);
      return;
    }
    setFormError(null);
    setPending(true);
    const error = await onSubmit(trimmed);
    setPending(false);
    if (error) setFormError(error);
    else onOpenChange(false);
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      icon={icon}
      tone={tone}
      pending={pending}
      onSubmit={submit}
      initialFocusRef={inputRef}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={unchanged} pending={pending} pendingText={pendingLabel}>
            {submitLabel}
          </Button>
        </>
      }
    >
      {children}
      <DialogField
        id={id}
        label={label}
        error={fieldError ?? (mode === "rename" && value !== "" && !trimmed ? t("dialogs.nameRequired") : null)}
      >
        <Input
          ref={inputRef}
          id={id}
          value={value}
          maxLength={200}
          placeholder={placeholder}
          autoComplete="off"
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? `${id}-error` : undefined}
          disabled={pending}
          onChange={(e) => {
            setValue(e.target.value);
            if (fieldError) setFieldError(null);
            if (formError) setFormError(null);
          }}
          onFocus={(e) => {
            // Rename: select the old name so typing replaces it.
            if (mode === "rename") e.currentTarget.select();
          }}
          className="h-11 text-base md:h-10 md:text-sm"
        />
      </DialogField>
      <DialogError>{formError}</DialogError>
    </ResponsiveDialog>
  );
}

interface ConfirmDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Names the item and says what will be lost. */
  description: React.ReactNode;
  confirmLabel: string;
  /** Deletes; resolves to an error message to show in the dialog, or null when it worked. */
  onConfirm: () => Promise<string | null>;
}

/** A destructive confirm: red icon, Cancel first, then the red action. */
export function ConfirmDeleteDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm }: ConfirmDeleteDialogProps) {
  const t = useT();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPending(false);
      setError(null);
    }
  }, [open]);

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    const failed = await onConfirm();
    setPending(false);
    if (failed) setError(failed);
    else onOpenChange(false);
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      icon={Trash2}
      tone="destructive"
      pending={pending}
      onSubmit={confirm}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" variant="destructive" pending={pending} pendingText={t("common.deleting")}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {error ? <DialogError>{error}</DialogError> : null}
    </ResponsiveDialog>
  );
}

/** Rename a file of one type, with the error shown in the dialog. */
export function RenameSetDialog({
  category,
  set,
  onOpenChange,
}: {
  category: SetCategory;
  set: { id: string; name: string } | null;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const actions = useSetActions(category);
  const type = setType(category);
  return (
    <NameDialog
      open={!!set}
      onOpenChange={onOpenChange}
      mode="rename"
      title={t("dialogs.renameFileTitle")}
      icon={Pencil}
      tone={type.tone}
      label={t("sets.fileName")}
      initialValue={set?.name ?? ""}
      submitLabel={t("common.save")}
      pendingLabel={t("common.saving")}
      onSubmit={async (name) => {
        if (!set) return null;
        let error: string | null = null;
        await actions.rename(set.id, name, { onError: (message) => (error = message) });
        return error;
      }}
    />
  );
}

/** Delete a file of one type, after a confirm that names it. */
export function DeleteSetDialog({
  category,
  set,
  onOpenChange,
}: {
  category: SetCategory;
  set: { id: string; name: string; count: number } | null;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const actions = useSetActions(category);
  const type = setType(category);
  return (
    <ConfirmDeleteDialog
      open={!!set}
      onOpenChange={onOpenChange}
      title={t("dialogs.deleteFileTitle")}
      description={
        set ? t("dialogs.deleteFileBody", { name: set.name, items: t(type.count, { count: set.count }) }) : null
      }
      confirmLabel={t("dialogs.deleteFileConfirm")}
      onConfirm={async () => {
        if (!set) return null;
        let error: string | null = null;
        await actions.remove(set.id, { onError: (message) => (error = message) });
        return error;
      }}
    />
  );
}

interface NewFileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preselected type. With `lockCategory`, the type can't be changed. */
  category: SetCategory;
  lockCategory?: boolean;
  /** "import" / "ai": the file is created, then its editor opens on the import panel. */
  purpose?: "create" | "import" | "ai";
  /** Called after the file was created and made active. */
  onCreated: (category: SetCategory, setId: string) => void;
}

/** Create a file: pick its type (when it isn't fixed) and name it. */
export function NewFileDialog({
  open,
  onOpenChange,
  category: initialCategory,
  lockCategory = false,
  purpose = "create",
  onCreated,
}: NewFileDialogProps) {
  const t = useT();
  const [category, setCategory] = useState<SetCategory>(initialCategory);
  const mcq = useSetActions("mcq");
  const reading = useSetActions("reading");
  const listening = useSetActions("Audio Flashcard");
  const actions = category === "mcq" ? mcq : category === "reading" ? reading : listening;
  const type = setType(category);
  const pickerId = useId();

  useEffect(() => {
    if (open) setCategory(initialCategory);
  }, [open, initialCategory]);

  return (
    <NameDialog
      open={open}
      onOpenChange={onOpenChange}
      mode="create"
      title={t(purpose === "import" ? "dialogs.importTitle" : purpose === "ai" ? "home.quickAi" : "dialogs.newFileTitle")}
      description={t(purpose === "import" ? "dialogs.importBody" : purpose === "ai" ? "dialogs.aiBody" : "dialogs.newFileBody")}
      icon={purpose === "import" ? Upload : purpose === "ai" ? Sparkles : FilePlus2}
      tone={type.tone}
      label={t("sets.fileName")}
      placeholder={t("sets.namePlaceholder", { number: actions.sets.length + 1 })}
      submitLabel={t(purpose === "create" ? "sets.create" : "dialogs.createAndContinue")}
      pendingLabel={t("sets.creating")}
      onSubmit={async (name) => {
        let error: string | null = null;
        const id = await actions.create(name, { onError: (message) => (error = message) });
        if (id) onCreated(category, id);
        return error;
      }}
    >
      {lockCategory ? null : (
        <fieldset>
          <legend id={pickerId} className="mb-2 block text-sm font-medium">
            {t("dialogs.fileType")}
          </legend>
          <div role="radiogroup" aria-labelledby={pickerId} className="grid grid-cols-3 gap-2">
            {SET_TYPES.map((option) => {
              const checked = option.category === category;
              return (
                <button
                  key={option.category}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => setCategory(option.category)}
                  onKeyDown={(e) => {
                    // Arrow keys move between the three types, like native radios.
                    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
                    e.preventDefault();
                    const i = SET_TYPES.indexOf(option);
                    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
                    const next = SET_TYPES[(i + step + SET_TYPES.length) % SET_TYPES.length];
                    setCategory(next.category);
                    (e.currentTarget.parentElement?.children[SET_TYPES.indexOf(next)] as HTMLElement | undefined)?.focus();
                  }}
                  tabIndex={checked ? 0 : -1}
                  className={cn(
                    "flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-xl border bg-background px-1 py-3 text-center text-sm font-medium transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30",
                    checked && option.selected
                  )}
                >
                  <span aria-hidden="true" className={cn("flex size-8 items-center justify-center rounded-lg", option.chip)}>
                    <option.icon className="size-4" />
                  </span>
                  <span className="leading-tight">{t(option.label)}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
    </NameDialog>
  );
}
