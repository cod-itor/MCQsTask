"use client";

import type React from "react";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { ArrowLeft, Braces, Check, LayoutList, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

export type EditorAccent = "blue" | "emerald" | "violet";
export type EditorView = "visual" | "json";

/** Accent classes per editor. Each pair keeps white text above 4.5:1 contrast. */
export const ACCENT = {
  blue: {
    chip: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
    button: "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700",
    selected: "border-blue-500/60 bg-blue-500/5 ring-1 ring-blue-500/30",
    text: "text-blue-700 dark:text-blue-300",
  },
  emerald: {
    chip: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
    button: "bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-700 dark:hover:bg-emerald-800",
    selected: "border-emerald-600/60 bg-emerald-500/5 ring-1 ring-emerald-600/30",
    text: "text-emerald-800 dark:text-emerald-300",
  },
  violet: {
    chip: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
    button: "bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-600 dark:hover:bg-violet-700",
    selected: "border-violet-500/60 bg-violet-500/5 ring-1 ring-violet-500/30",
    text: "text-violet-700 dark:text-violet-300",
  },
} as const;

/** "⌘" on Apple devices, "Ctrl" elsewhere (after mount, so server and client HTML match). */
const noSubscribe = () => () => {};
const clientModKey = () => {
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    "";
  return /mac|iphone|ipad|ipod/i.test(platform) ? "⌘" : "Ctrl";
};
export function useModKey() {
  return useSyncExternalStore(noSubscribe, clientModKey, () => "Ctrl");
}

/**
 * Desktop shortcuts: Ctrl/Cmd+S saves, Ctrl/Cmd+Enter adds an item.
 * Ctrl/Cmd+S never opens the browser's "Save page" dialog while an editor is open.
 */
export function useEditorShortcuts({ onSave, onAdd }: { onSave?: () => void; onAdd?: () => void }) {
  const ref = useRef({ onSave, onAdd });
  useLayoutEffect(() => {
    ref.current = { onSave, onAdd };
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        ref.current.onSave?.();
      } else if (e.key === "Enter") {
        // Not while a dialog or sheet is open on top of the editor.
        if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
        if (!ref.current.onAdd) return;
        e.preventDefault();
        ref.current.onAdd();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
}

/**
 * Opens the import panel when the page was opened with ?import=1 (the Import button
 * creates a file and sends you here) or ?import=ai / ?import=paste (Create with AI),
 * then drops the flag from the URL. `openImport` gets which one was asked for.
 */
export function useImportFromUrl(ready: boolean, openImport: (flow: "file" | "ai" | "paste") => void) {
  useEffect(() => {
    // Wait for the file (the page can mount once before the saved selection is restored).
    if (!ready) return;
    const params = new URLSearchParams(window.location.search);
    const flag = params.get("import");
    if (flag !== "1" && flag !== "ai" && flag !== "paste") return;
    params.delete("import");
    const rest = params.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (rest ? `?${rest}` : ""));
    openImport(flag === "1" ? "file" : flag);
    // Once the file is there.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
}

/** Hides the site navbar while an editor is open (the editor is a full-screen view). */
function useFullScreenEditor() {
  useEffect(() => {
    document.body.classList.add("exam-mode");
    document.documentElement.classList.add("exam-mode");
    window.scrollTo(0, 0);
    return () => {
      document.body.classList.remove("exam-mode");
      document.documentElement.classList.remove("exam-mode");
    };
  }, []);
}

interface EditorShellProps {
  accent: EditorAccent;
  icon: React.ElementType;
  /** The editor's name, e.g. "MCQ editor". */
  title: string;
  subjectName?: string;
  setName?: string;
  /** e.g. "12 questions". */
  countLabel?: string;
  hasUnsavedChanges: boolean;
  onBack?: () => void;
  onSave: () => void;
  canSave: boolean;
  isSaving: boolean;
  /** The ⋯ menu. */
  menu?: React.ReactNode;
  /** Visual / JSON switch; hidden when `onViewChange` is missing. */
  view?: EditorView;
  onViewChange?: (view: EditorView) => void;
  /** Shows a loading state instead of the editor (e.g. the set's content isn't loaded yet). */
  loading?: boolean;
  /** Extra class for the full-screen container (e.g. a higher z-index). */
  className?: string;
  children: React.ReactNode;
}

/**
 * The frame shared by the MCQ, Reading and Listening editors: a sticky top bar with
 * back, where you are, save state, Save and more actions, and a scrolling body.
 */
export function EditorShell({
  accent,
  icon: Icon,
  title,
  subjectName,
  setName,
  countLabel,
  hasUnsavedChanges,
  onBack,
  onSave,
  canSave,
  isSaving,
  menu,
  view,
  onViewChange,
  loading = false,
  className,
  children,
}: EditorShellProps) {
  const t = useT();
  const mod = useModKey();
  useFullScreenEditor();
  const a = ACCENT[accent];

  return (
    <div className={cn("fixed inset-0 z-40 flex flex-col bg-background text-foreground", className)}>
      {/* data-toast-anchor: toasts appear below this bar, never over Save. */}
      <header data-toast-anchor className="shrink-0 border-b bg-background">
        <div className="mx-auto flex w-full max-w-[1600px] items-center gap-2 px-2 py-2 sm:px-4 md:gap-3 md:px-6">
          {onBack && (
            <Button
              variant="ghost"
              onClick={onBack}
              className="size-11 shrink-0 px-0 sm:w-auto sm:px-3 lg:h-9"
              aria-label={t("common.back")}
            >
              <ArrowLeft aria-hidden="true" />
              <span className="hidden sm:inline">{t("common.back")}</span>
            </Button>
          )}
          <span
            aria-hidden="true"
            className={cn("hidden size-9 shrink-0 items-center justify-center rounded-lg md:flex", a.chip)}
          >
            <Icon className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base leading-tight font-semibold tracking-tight md:text-lg">
              {setName || title}
            </h1>
            <p className="truncate text-xs text-muted-foreground md:text-sm">
              {setName ? (
                <>
                  <span>{title}</span>
                  {subjectName && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="sr-only">, </span>
                      <span>{subjectName}</span>
                    </>
                  )}
                </>
              ) : (
                subjectName
              )}
              {countLabel && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="sr-only">, </span>
                  <span className="whitespace-nowrap">{countLabel}</span>
                </>
              )}
            </p>
          </div>

          {/* Save state: a label from sm. Phones: read out only; the Save button shows a dot. */}
          <p
            aria-live="polite"
            className={cn(
              "sr-only shrink-0 items-center gap-1.5 text-xs font-medium sm:not-sr-only sm:flex",
              hasUnsavedChanges ? "text-warning" : "text-muted-foreground"
            )}
          >
            {isSaving ? (
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : hasUnsavedChanges ? (
              <span className="size-2 rounded-full bg-current" aria-hidden="true" />
            ) : (
              <Check className="size-3.5" aria-hidden="true" />
            )}
            <span>
              {isSaving ? t("common.saving") : hasUnsavedChanges ? t("editorUi.unsaved") : t("editorUi.allSaved")}
            </span>
          </p>

          {onViewChange && view && (
            <div
              role="group"
              aria-label={t("editorUi.viewLabel")}
              className="hidden shrink-0 items-center rounded-lg bg-muted p-0.5 md:flex"
            >
              {(["visual", "json"] as const).map((v) => {
                const VIcon = v === "visual" ? LayoutList : Braces;
                const active = view === v;
                return (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onViewChange(v)}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      active ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <VIcon className="size-4" aria-hidden="true" />
                    {v === "visual" ? t("editorUi.viewVisual") : t("editorUi.viewJson")}
                  </button>
                );
              })}
            </div>
          )}

          <Button
            onClick={onSave}
            disabled={!canSave}
            pending={isSaving}
            pendingText={t("common.saving")}
            title={t("editorUi.saveShortcut", { keys: `${mod}+S` })}
            className={cn("relative h-11 shrink-0 px-4 lg:h-9", a.button)}
          >
            <Save aria-hidden="true" />
            {t("common.save")}
            {hasUnsavedChanges && !isSaving ? (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 size-3 rounded-full border-2 border-background bg-warning sm:hidden"
              />
            ) : null}
          </Button>
          {menu}
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
        {loading ? (
          <div role="status" className="flex h-full min-h-60 items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            {t("editorUi.loadingContent")}
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  );
}

/** "Leave without saving?" confirmation, shared by the editors. */
export function LeaveEditorDialog({
  open,
  onOpenChange,
  onConfirm,
  title,
  body,
  stayLabel,
  leaveLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  title: string;
  body: string;
  stayLabel: string;
  leaveLabel: string;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 lg:h-9">{stayLabel}</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="h-11 bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 lg:h-9 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40"
          >
            {leaveLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Centered message used for "no file selected" and "nothing here yet". */
export function EditorEmptyState({
  icon: Icon,
  iconClassName,
  title,
  body,
  children,
}: {
  icon: React.ElementType;
  iconClassName?: string;
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-6 pb-16 md:px-6">
      <section className="animate-in fade-in slide-in-from-bottom-2 rounded-2xl border border-dashed bg-card px-6 py-12 text-center duration-300 motion-reduce:animate-none sm:px-10">
        <div className="mx-auto flex max-w-md flex-col items-center">
          <span
            aria-hidden="true"
            className={cn("mb-4 flex size-14 items-center justify-center rounded-2xl", iconClassName)}
          >
            <Icon className="size-7" />
          </span>
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-2 text-pretty text-sm text-muted-foreground">{body}</p>
          {children}
        </div>
      </section>
    </div>
  );
}
