"use client";

import type React from "react";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  Braces,
  FileJson,
  FolderOpen,
  LayoutList,
  ListChecks,
  Plus,
  Save,
  Sparkles,
  Upload,
} from "lucide-react";
import { useSubjects } from "@/lib/subject-context";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MCQStructuredEditor } from "./mcq-structured-editor";
import { MCQJSONEditor } from "./mcq-json-editor";
import { ImportBehaviorModal } from "./import-behavior-modal";
import { HowToImportModal } from "@/components/how-to-import-modal";
import { SearchMcqs } from "./search-mcqs";
import { AddManualQuestion } from "./add-manual-question";
import { EditorActionsMenu } from "./editor-actions-menu";
import { parseJSONFile, exportMCQsToJSON } from "@/lib/mcq-file-handler";
import { saveErrorMessage } from "@/lib/save-error";
import { toast } from "sonner";
import { validateMCQs } from "@/lib/mcq-validation";
import type { MCQ } from "@/lib/types";
import {
  areListsEqual,
  formatErrorList,
  getPayloadSizeError,
  multilineToast,
  useUnsavedChangesWarning,
} from "@/lib/editor-utils";
import { truncateName } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";

// Generate unique ID for MCQs using crypto.randomUUID
const generateUniqueId = () => {
  return crypto.randomUUID();
};

// Ensure all MCQs have unique IDs
const ensureUniqueIds = (mcqs: MCQ[]): MCQ[] => {
  const seenIds = new Set<string>();
  return mcqs.map((mcq) => {
    if (!mcq.id || seenIds.has(mcq.id)) {
      const newId = generateUniqueId();
      seenIds.add(newId);
      return { ...mcq, id: newId };
    }
    seenIds.add(mcq.id);
    return mcq;
  });
};

interface MCQEditorPageProps {
  onMcqsLoaded: () => void;
  darkMode: boolean;
  onBack?: () => void;
  context?: "full" | "practice";
  currentQuestionIndex?: number;
}

export function MCQEditorPage({
  onMcqsLoaded,
  darkMode,
  onBack,
}: MCQEditorPageProps) {
  const { subjects, activeSubjectId, activeMcqSetId, getMcqSet, updateMcqSet, createMcqSet, setActiveMcqSet, mcqSets } =
    useSubjects();
  const t = useT();
  /** "1 question", "12 questions" */
  const countQuestions = (n: number) => t("mcqEditor.questionCount", { count: n });
  const [mcqs, setMcqs] = useState<MCQ[]>([]);
  const [lastValidMcqs, setLastValidMcqs] = useState<MCQ[]>([]);
  const [filteredMcqs, setFilteredMcqs] = useState<MCQ[]>([]);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [activeTab, setActiveTab] = useState<"guided" | "json">("guided");
  const [showImportBehavior, setShowImportBehavior] = useState(false);
  const [pendingImportMcqs, setPendingImportMcqs] = useState<MCQ[]>([]);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [showAddManual, setShowAddManual] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentSubject = subjects.find((s) => s.id === activeSubjectId);
  const currentSet = getMcqSet(activeSubjectId, activeMcqSetId);
  const hasUnsavedChanges = !areListsEqual(mcqs, lastValidMcqs);

  // Warn before a refresh or tab close loses unsaved edits.
  useUnsavedChangesWarning(hasUnsavedChanges);

  // Hide navbar when component mounts
  useEffect(() => {
    document.body.classList.add("exam-mode");
    document.documentElement.classList.add("exam-mode");
    window.scrollTo(0, 0);

    return () => {
      document.body.classList.remove("exam-mode");
      document.documentElement.classList.remove("exam-mode");
    };
  }, []);

  useEffect(() => {
    if (activeSubjectId && activeMcqSetId) {
      const subjectSet = getMcqSet(activeSubjectId, activeMcqSetId);
      if (subjectSet) {
        const mcqsWithIds = ensureUniqueIds(subjectSet.mcqs);
        setMcqs(mcqsWithIds);
        setFilteredMcqs(mcqsWithIds);
        setLastValidMcqs(mcqsWithIds);
      }
    } else {
      setMcqs([]);
      setFilteredMcqs([]);
      setLastValidMcqs([]);
    }
  }, [activeSubjectId, activeMcqSetId, mcqSets]);

  // Messages are handled entirely by sonner toasts.

  const openFilePicker = () => fileInputRef.current?.click();

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    // Reset the input so choosing the same file again still triggers an import.
    input.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed) && parsed.length > 0) {
        if ("header" in parsed[0] || "content" in parsed[0]) {
          toast.error(t("mcqEditor.wrongFileReading"));
          return;
        }
        if (("q" in parsed[0] || "word" in parsed[0] || "question" in parsed[0]) && !("opts" in parsed[0] || "options" in parsed[0])) {
          toast.error(t("mcqEditor.wrongFileListening"));
          return;
        }
      }
    } catch {
      // Ignore JSON parse errors here; parseJSONFile will catch and report them
    }

    const result = await parseJSONFile(file, t);
    if (result.isValid && result.mcqs) {
      const mcqsWithIds = ensureUniqueIds(result.mcqs);
      if (mcqs.length === 0) {
        // Nothing to replace or add to: just add the questions.
        setMcqs(mcqsWithIds);
        setFilteredMcqs(mcqsWithIds);
        toast.success(t("mcqEditor.addedNotSaved", { count: mcqsWithIds.length }));
        return;
      }
      setPendingImportMcqs(mcqsWithIds);
      setShowImportBehavior(true);
    } else {
      const errorDetails = formatErrorList(
        result.errors.map(
          (e) =>
            e.mcqIndex >= 0
              ? t("mcqEditor.errorLineQuestion", { number: e.mcqIndex + 1, message: e.message })
              : t("mcqEditor.errorLineFile", { message: e.message })
        ),
        undefined,
        t
      );
      toast.error(t("mcqEditor.importFailed"), { description: errorDetails, ...multilineToast });
    }
  };

  const handleImportBehavior = async (behavior: "override" | "add" | "new", newSetName?: string) => {
    if (behavior === "new" && activeSubjectId) {
      const defaultName = newSetName?.trim() || t("mcqEditor.defaultSetName");
      const sizeError = getPayloadSizeError(pendingImportMcqs, undefined, t);
      if (sizeError) {
        toast.error(sizeError);
        throw new Error(sizeError);
      }
      let newId: string;
      try {
        newId = await createMcqSet(activeSubjectId, defaultName, pendingImportMcqs);
      } catch (error) {
        toast.error(saveErrorMessage(error, t("mcqEditor.createFailed", { name: truncateName(defaultName) })));
        // Let the import dialog stay open so the user can retry.
        throw error;
      }

      setActiveMcqSet(newId);

      setMcqs(pendingImportMcqs);
      setFilteredMcqs(pendingImportMcqs);
      toast.success(t("mcqEditor.createdSet", { name: truncateName(defaultName), count: pendingImportMcqs.length }));
    } else if (behavior === "override") {
      setMcqs(pendingImportMcqs);
      setFilteredMcqs(pendingImportMcqs);
      toast.success(t("mcqEditor.importedReplaced", { count: pendingImportMcqs.length }));
    } else {
      const combined = [...mcqs, ...pendingImportMcqs];
      setMcqs(combined);
      setFilteredMcqs(combined);
      toast.success(
        t("mcqEditor.importedAdded", { count: pendingImportMcqs.length, total: combined.length })
      );
    }
    setShowImportBehavior(false);
    setPendingImportMcqs([]);
  };

  const handleAddManualQuestion = (mcq: MCQ) => {
    const mcqWithId = { ...mcq, id: mcq.id || generateUniqueId() };
    const updated = [...mcqs, mcqWithId];
    setMcqs(updated);
    setFilteredMcqs(updated);
    toast.success(t("mcqEditor.questionAdded"));
    setShowAddManual(false);
  };

  const handleClearAll = () => {
    // Only clears the editor: the saved file changes when the user saves.
    const previous = mcqs;
    setMcqs([]);
    setFilteredMcqs([]);
    toast.success(t("mcqEditor.removedAll", { count: previous.length }), {
      action: {
        label: t("mcqEditor.undo"),
        onClick: () => {
          setMcqs(previous);
          setFilteredMcqs(previous);
        },
      },
    });
  };

  const handleSave = () => {
    if (!activeSubjectId) {
      toast.error(t("mcqEditor.selectSubjectFirst"));
      return;
    }

    const validation = validateMCQs(mcqs, {}, t);
    if (!validation.isValid) {
      const errorDetails = formatErrorList(
        validation.errors.map((e) =>
          t("mcqEditor.errorLineQuestion", { number: e.mcqIndex + 1, message: e.message })
        ),
        undefined,
        t
      );
      toast.error(t("mcqEditor.needsFixing"), { description: errorDetails, ...multilineToast });
      return;
    }

    const sizeError = getPayloadSizeError(mcqs, undefined, t);
    if (sizeError) {
      toast.error(sizeError);
      return;
    }

    setShowSaveDialog(true);
  };

  const confirmSave = async () => {
    if (!activeSubjectId || !activeMcqSetId) return;
    setIsSaving(true);
    try {
      await updateMcqSet(activeSubjectId, activeMcqSetId, mcqs);
      setLastValidMcqs(mcqs);
      toast.success(
        currentSet?.name
          ? t("mcqEditor.savedTo", { count: mcqs.length, name: truncateName(currentSet.name) })
          : t("mcqEditor.saved", { count: mcqs.length })
      );
      setShowSaveDialog(false);

      setTimeout(() => {
        onMcqsLoaded();
      }, 1500);
    } catch (error) {
      toast.error(saveErrorMessage(error, t("mcqEditor.saveFailed")));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRollback = () => {
    setMcqs(lastValidMcqs);
    setFilteredMcqs(lastValidMcqs);
    toast.success(t("mcqEditor.reverted"));
  };

  const handleLoadExample = () => {
    const example = [
      {
        id: generateUniqueId(),
        q: "What is 2 + 2?",
        opts: ["3", "4", "5", "6"],
        answer: 1,
        explanation: "2 + 2 equals 4",
      },
    ];
    setMcqs(example as MCQ[]);
    setFilteredMcqs(example as MCQ[]);
    toast.success(t("mcqEditor.exampleLoaded"));
  };

  const isEmptyState = mcqs.length === 0;
  const hasFile = Boolean(activeSubjectId && activeMcqSetId);
  const canSave = mcqs.length > 0 && activeSubjectId;
  const canRollback =
    mcqs.length > 0 && hasUnsavedChanges;

  const handleBack = () => {
    if (hasUnsavedChanges) {
      setShowUnsavedDialog(true);
    } else {
      onBack?.();
    }
  };

  const confirmNavigation = () => {
    setShowUnsavedDialog(false);
    onBack?.();
  };

  return (
    <div className="fixed inset-0 z-40 overflow-x-hidden overflow-y-auto overscroll-contain bg-background text-foreground">
      {/* One hidden file input, opened by the "Import" buttons. */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleFileUpload}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
      />

      {/* Sticky header */}
      <header className="sticky top-0 z-30 border-b bg-background md:bg-background/80 md:backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:px-6">
          {onBack && (
            <Button variant="ghost" onClick={handleBack} className="-ml-2 h-11 gap-1.5 px-3 md:h-9">
              <ArrowLeft aria-hidden="true" />
              {t("common.back")}
            </Button>
          )}
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span
              aria-hidden="true"
              className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 sm:flex dark:text-blue-400"
            >
              <ListChecks className="size-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold tracking-tight md:text-xl">{t("mcqEditor.title")}</h1>
              {currentSubject && currentSet && (
                <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
                  <span className="min-w-0 max-w-full truncate">{currentSubject.name}</span>
                  <span aria-hidden="true">›</span>
                  <span className="sr-only">, </span>
                  <span className="min-w-0 max-w-full truncate">{currentSet.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="sr-only">, </span>
                  <span className="whitespace-nowrap">{countQuestions(mcqs.length)}</span>
                  {hasUnsavedChanges && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="sr-only">, </span>
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-warning">
                        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                        {t("mcqEditor.unsavedChanges")}
                      </span>
                    </>
                  )}
                </p>
              )}
            </div>
          </div>

          {/* Actions */}
          {!isEmptyState && (
            <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
              <Button
                onClick={handleSave}
                disabled={!canSave}
                pending={isSaving}
                pendingText={t("common.saving")}
                className="h-11 flex-1 sm:flex-none md:h-9"
              >
                <Save aria-hidden="true" />
                {t("mcqEditor.saveChanges")}
              </Button>
              <EditorActionsMenu
                onExport={() =>
                  exportMCQsToJSON(
                    mcqs,
                    `${currentSubject?.name || "mcqs"}.json`
                  )
                }
                onRollback={handleRollback}
                onClearAll={handleClearAll}
                canRollback={canRollback}
                hasMcqs={mcqs.length > 0}
                darkMode={darkMode}
              />
              <HowToImportModal category="mcq" darkMode={darkMode} compact />
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6 pb-16 md:px-6">
        {/* No file selected */}
        {!hasFile && (
          <section
            aria-labelledby="mcq-no-file-title"
            className="animate-in fade-in slide-in-from-bottom-2 rounded-2xl border border-dashed bg-card px-6 py-12 text-center duration-300 motion-reduce:animate-none sm:px-10"
          >
            <div className="mx-auto flex max-w-md flex-col items-center">
              <span
                aria-hidden="true"
                className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-warning/10 text-warning"
              >
                <FolderOpen className="size-7" />
              </span>
              <h2 id="mcq-no-file-title" className="text-xl font-semibold tracking-tight">
                {t("mcqEditor.noFileTitle")}
              </h2>
              <p className="mt-2 text-pretty text-sm text-muted-foreground">
                {t("mcqEditor.noFileBody")}
              </p>
              {onBack && (
                <Button variant="outline" onClick={handleBack} className="mt-6 h-11 md:h-9">
                  <ArrowLeft aria-hidden="true" />
                  {t("mcqEditor.backToDashboard")}
                </Button>
              )}
            </div>
          </section>
        )}

        {/* Empty state */}
        {isEmptyState && hasFile && (
          <section
            aria-labelledby="mcq-empty-title"
            className="animate-in fade-in slide-in-from-bottom-2 rounded-2xl border border-dashed bg-card px-6 py-12 text-center duration-300 motion-reduce:animate-none sm:px-10"
          >
            <div className="mx-auto flex max-w-md flex-col items-center">
              <span
                aria-hidden="true"
                className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400"
              >
                <FileJson className="size-7" />
              </span>
              <h2 id="mcq-empty-title" className="text-xl font-semibold tracking-tight">
                {t("mcqEditor.emptyTitle")}
              </h2>
              <p className="mt-2 text-pretty text-sm text-muted-foreground">
                {t("mcqEditor.emptyBody")}
              </p>

              <div className="mt-6 grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-center">
                <Button onClick={openFilePicker} className="h-11 md:h-9">
                  <Upload aria-hidden="true" />
                  {t("mcqEditor.importJsonFile")}
                </Button>
                <Button variant="outline" onClick={() => setShowAddManual(true)} className="h-11 md:h-9">
                  <Plus aria-hidden="true" />
                  {t("mcqEditor.addManually")}
                </Button>
                <Button variant="outline" onClick={handleLoadExample} className="h-11 md:h-9">
                  <Sparkles aria-hidden="true" />
                  {t("mcqEditor.loadExample")}
                </Button>
              </div>
              <div className="mt-3">
                <HowToImportModal category="mcq" darkMode={darkMode} />
              </div>
            </div>
          </section>
        )}

        {/* Main editor content */}
        {!isEmptyState && (
          <div className="space-y-6">
            {/* Toolbar: search and quick actions */}
            <div className="flex flex-col gap-3 md:flex-row md:items-start">
              <div className="min-w-0 flex-1">
                <SearchMcqs
                  mcqs={mcqs}
                  onFilterChange={setFilteredMcqs}
                  darkMode={darkMode}
                />
              </div>
              <div className="flex gap-2 md:shrink-0">
                <Button
                  onClick={() => setShowAddManual(true)}
                  className="h-11 flex-1 md:h-9 md:flex-none"
                >
                  <Plus aria-hidden="true" />
                  {t("mcqEditor.addQuestion")}
                </Button>
                <Button
                  variant="outline"
                  onClick={openFilePicker}
                  className="h-11 flex-1 md:h-9 md:flex-none"
                >
                  <Upload aria-hidden="true" />
                  {t("mcqEditor.import")}
                </Button>
              </div>
            </div>

            {/* Editor tabs */}
            <Tabs
              value={activeTab}
              onValueChange={(val) => setActiveTab(val as "guided" | "json")}
            >
              <TabsList className="grid h-11 w-full grid-cols-2 sm:w-80 md:h-10">
                <TabsTrigger value="guided">
                  <LayoutList aria-hidden="true" />
                  {t("mcqEditor.visualEditor")}
                </TabsTrigger>
                <TabsTrigger value="json">
                  <Braces aria-hidden="true" />
                  {t("mcqEditor.jsonEditor")}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="guided" className="mt-4 space-y-4">
                <MCQStructuredEditor
                  mcqs={mcqs}
                  onChange={setMcqs}
                  darkMode={darkMode}
                  displayedMcqs={filteredMcqs}
                />
              </TabsContent>

              <TabsContent value="json" className="mt-4">
                <MCQJSONEditor
                  mcqs={mcqs}
                  onChange={setMcqs}
                  darkMode={darkMode}
                />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </main>

      {/* Dialogs */}
      <AlertDialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("mcqEditor.saveDialogTitle", { count: mcqs.length })}</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {rich(t("mcqEditor.saveDialogBody"), {
                target: (
                  <span className="font-medium text-foreground">
                    {`"${currentSubject?.name ?? ""} › ${currentSet?.name ?? ""}"`}
                  </span>
                ),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSaving} className="h-11 md:h-9">
              {t("common.cancel")}
            </AlertDialogCancel>
            <Button
              onClick={confirmSave}
              pending={isSaving}
              pendingText={t("common.saving")}
              className="h-11 md:h-9"
            >
              {t("common.save")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ImportBehaviorModal
        open={showImportBehavior}
        onOpenChange={setShowImportBehavior}
        newMcqs={pendingImportMcqs}
        existingMcqCount={mcqs.length}
        onConfirm={handleImportBehavior}
        darkMode={darkMode}
      />

      <AlertDialog
        open={showUnsavedDialog}
        onOpenChange={setShowUnsavedDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("mcqEditor.leaveTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("mcqEditor.leaveBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{t("mcqEditor.stay")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmNavigation}
              className="h-11 bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 md:h-9 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40"
            >
              {t("mcqEditor.leaveWithoutSaving")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Add a question */}
      <Dialog open={showAddManual} onOpenChange={setShowAddManual}>
        <DialogContent
          // Clicking outside shouldn't throw away a half-written question.
          onInteractOutside={(e) => e.preventDefault()}
          className="max-h-[90vh] overflow-y-auto overscroll-contain sm:max-w-2xl supports-[height:100dvh]:max-h-[90dvh]"
        >
          <DialogHeader>
            <DialogTitle>{t("mcqEditor.addDialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("mcqEditor.addDialogBody")}
            </DialogDescription>
          </DialogHeader>
          <AddManualQuestion
            onAdd={handleAddManualQuestion}
            onClose={() => setShowAddManual(false)}
            darkMode={darkMode}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
