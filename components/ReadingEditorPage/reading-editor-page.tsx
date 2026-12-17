"use client";

import type React from "react";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  BookOpen,
  Braces,
  FileJson,
  FolderOpen,
  LayoutList,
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
import { ReadingStructuredEditor } from "./reading-structured-editor";
import { ReadingJSONEditor } from "./reading-json-editor";
import { ImportBehaviorModal } from "@/components/MCQEditorPage/import-behavior-modal";
import { EditorActionsMenu } from "@/components/MCQEditorPage/editor-actions-menu";
import { HowToImportModal } from "@/components/how-to-import-modal";
import { parseReadingJSONFile, exportReadingToJSON } from "@/lib/reading-file-handler";
import { saveErrorMessage } from "@/lib/save-error";
import { toast } from "sonner";
import { validateReadingPassages } from "@/lib/reading-validation";
import type { ReadingPassage } from "@/lib/types";
import {
  areListsEqual,
  formatErrorList,
  getPayloadSizeError,
  multilineToast,
  useUnsavedChangesWarning,
} from "@/lib/editor-utils";
import { SearchReading } from "./search-reading";
import { truncateName } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";

const generateUniqueId = () => crypto.randomUUID();

const ensureUniqueIds = (passages: ReadingPassage[]): ReadingPassage[] => {
  const seenIds = new Set<string>();
  return passages.map((passage) => {
    let passageId = passage.id;
    if (!passageId || seenIds.has(passageId)) {
      passageId = generateUniqueId();
    }
    seenIds.add(passageId);

    const seenQIds = new Set<string>();
    const newQs = passage.questions.map(q => {
      let qId = q.id;
      if (!qId || seenQIds.has(qId)) {
        qId = generateUniqueId();
      }
      seenQIds.add(qId);
      return { ...q, id: qId };
    });

    return { ...passage, id: passageId, questions: newQs };
  });
};

/** Reading accent: emerald-700 keeps white text above 4.5:1 contrast. */
const accentButton = "bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-700 dark:hover:bg-emerald-800";

interface ReadingEditorPageProps {
  onReadingLoaded: () => void;
  darkMode: boolean;
  onBack?: () => void;
}

export function ReadingEditorPage({
  onReadingLoaded,
  darkMode,
  onBack,
}: ReadingEditorPageProps) {
  const t = useT();
  /** "1 passage", "4 passages" */
  const countPassages = (n: number) => t("readingEditor.passageCount", { count: n });
  const { subjects, activeSubjectId, activeReadingSetId, getReadingSet, updateReadingSet, createReadingSet, setActiveReadingSet, readingSets } = useSubjects();
  const [passages, setPassages] = useState<ReadingPassage[]>([]);
  const [filteredPassages, setFilteredPassages] = useState<ReadingPassage[]>([]);
  const [lastValidPassages, setLastValidPassages] = useState<ReadingPassage[]>([]);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [activeTab, setActiveTab] = useState<"guided" | "json">("guided");
  const [showImportBehavior, setShowImportBehavior] = useState(false);
  const [pendingImportPassages, setPendingImportPassages] = useState<ReadingPassage[]>([]);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentSubject = subjects.find((s) => s.id === activeSubjectId);
  const currentSet = getReadingSet(activeSubjectId, activeReadingSetId);
  const hasUnsavedChanges = !areListsEqual(passages, lastValidPassages);

  // Warn before a refresh or tab close loses unsaved edits.
  useUnsavedChangesWarning(hasUnsavedChanges);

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
    if (activeSubjectId && activeReadingSetId) {
      const subjectSet = getReadingSet(activeSubjectId, activeReadingSetId);
      if (subjectSet) {
        const passagesWithIds = ensureUniqueIds(subjectSet.passages);
        setPassages(passagesWithIds);
        setFilteredPassages(passagesWithIds);
        setLastValidPassages(passagesWithIds);
      }
    } else {
      setPassages([]);
      setFilteredPassages([]);
      setLastValidPassages([]);
    }
  }, [activeSubjectId, activeReadingSetId, readingSets]);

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
        if (("q" in parsed[0] || "question" in parsed[0] || "opts" in parsed[0] || "options" in parsed[0]) && ("opts" in parsed[0] || "options" in parsed[0])) {
          toast.error(t("readingEditor.mcqFile"));
          return;
        }
        if (("q" in parsed[0] || "word" in parsed[0] || "question" in parsed[0]) && !("opts" in parsed[0] || "options" in parsed[0])) {
          toast.error(t("readingEditor.listeningFile"));
          return;
        }
      }
    } catch {
      // Ignore JSON parse errors here; parseReadingJSONFile will catch and report them
    }

    const result = await parseReadingJSONFile(file, t);
    if (result.isValid && result.passages) {
      const passagesWithIds = ensureUniqueIds(result.passages);
      if (passages.length === 0) {
        // Nothing to replace or add to: just add the passages.
        setPassages(passagesWithIds);
        setFilteredPassages(passagesWithIds);
        toast.success(t("readingEditor.addedNotSaved", { passages: countPassages(passagesWithIds.length) }));
        return;
      }
      setPendingImportPassages(passagesWithIds);
      setShowImportBehavior(true);
    } else {
      const errorDetails = formatErrorList(
        result.errors.map((e) =>
          e.passageIndex >= 0
            ? t("readingEditor.errorInPassage", { number: e.passageIndex + 1, message: e.message })
            : t("readingEditor.errorInFile", { message: e.message })
        ),
        undefined,
        t
      );
      toast.error(t("readingEditor.importFailed"), { description: errorDetails, ...multilineToast });
    }
  };

  const handleImportBehavior = async (behavior: "override" | "add" | "new", newSetName?: string) => {
    if (behavior === "new" && activeSubjectId) {
      const defaultName = newSetName?.trim() || t("readingEditor.newSetName");
      const sizeError = getPayloadSizeError(pendingImportPassages, undefined, t);
      if (sizeError) {
        toast.error(sizeError);
        throw new Error(sizeError);
      }
      let newId: string;
      try {
        newId = await createReadingSet(activeSubjectId, defaultName, pendingImportPassages);
      } catch (error) {
        toast.error(saveErrorMessage(error, t("readingEditor.createFailed", { name: truncateName(defaultName) })));
        // Let the import dialog stay open so the user can retry.
        throw error;
      }

      setActiveReadingSet(newId);

      setPassages(pendingImportPassages);
      setFilteredPassages(pendingImportPassages);
      toast.success(t("readingEditor.created", { name: truncateName(defaultName), passages: countPassages(pendingImportPassages.length) }));
    } else if (behavior === "override") {
      setPassages(pendingImportPassages);
      setFilteredPassages(pendingImportPassages);
      toast.success(t("readingEditor.importReplaced", { passages: countPassages(pendingImportPassages.length) }));
    } else {
      const combined = [...passages, ...pendingImportPassages];
      setPassages(combined);
      setFilteredPassages(combined);
      toast.success(t("readingEditor.importAdded", { passages: countPassages(pendingImportPassages.length), total: combined.length }));
    }
    setShowImportBehavior(false);
    setPendingImportPassages([]);
  };

  const handleClearAll = () => {
    // Only clears the editor: the saved file changes when the user saves.
    const previous = passages;
    setPassages([]);
    setFilteredPassages([]);
    toast.success(t("readingEditor.cleared", { passages: countPassages(previous.length) }), {
      action: {
        label: t("readingEditor.undo"),
        onClick: () => {
          setPassages(previous);
          setFilteredPassages(previous);
        },
      },
    });
  };

  const handleSave = () => {
    if (!activeSubjectId) {
      toast.error(t("readingEditor.selectSubject"));
      return;
    }

    const validation = validateReadingPassages(passages, {}, t);
    if (!validation.isValid) {
      const errorDetails = formatErrorList(
        validation.errors.map((e) => t("readingEditor.errorInPassage", { number: e.passageIndex + 1, message: e.message })),
        undefined,
        t
      );
      toast.error(t("readingEditor.needsFixing"), { description: errorDetails, ...multilineToast });
      return;
    }

    const sizeError = getPayloadSizeError(passages, undefined, t);
    if (sizeError) {
      toast.error(sizeError);
      return;
    }

    setShowSaveDialog(true);
  };

  const confirmSave = async () => {
    if (!activeSubjectId || !activeReadingSetId) return;
    setIsSaving(true);
    try {
      await updateReadingSet(activeSubjectId, activeReadingSetId, passages);
      setLastValidPassages(passages);
      toast.success(
        currentSet?.name
          ? t("readingEditor.savedTo", { passages: countPassages(passages.length), name: truncateName(currentSet.name) })
          : t("readingEditor.saved", { passages: countPassages(passages.length) })
      );
      setShowSaveDialog(false);

      setTimeout(() => {
        onReadingLoaded();
      }, 1500);
    } catch (error) {
      toast.error(saveErrorMessage(error, t("readingEditor.saveFailed")));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRollback = () => {
    setPassages(lastValidPassages);
    setFilteredPassages(lastValidPassages);
    toast.success(t("readingEditor.reverted"));
  };

  const handleLoadExample = () => {
    const example = [{
      id: generateUniqueId(),
      header: "Example Passage",
      content: "This is a [blank] passage.",
      questions: [{
        id: "1",
        text: "This is a [blank] passage.",
        answer: "sample",
        options: ["sample", "real"]
      }],
      globalOptions: ["sample", "real"]
    }];
    setPassages(example as ReadingPassage[]);
    setFilteredPassages(example as ReadingPassage[]);
    toast.success(t("readingEditor.exampleLoaded"));
  };

  const handleAddManualPassage = () => {
    const newPassage: ReadingPassage = {
      id: generateUniqueId(),
      header: t("readingEditor.newPassageHeader"),
      content: t("readingEditor.newPassageContent"),
      questions: [{
        id: generateUniqueId(),
        text: t("readingEditor.newPassageQuestion"),
        answer: "",
        options: [t("readingEditor.newPassageOption", { number: 1 }), t("readingEditor.newPassageOption", { number: 2 })]
      }],
      globalOptions: []
    };
    const updated = [newPassage, ...passages];
    setPassages(updated);
    setFilteredPassages(updated);
    toast.success(t("readingEditor.passageAdded"));
    setActiveTab("guided");
  };

  const isEmptyState = passages.length === 0;
  const hasFile = Boolean(activeSubjectId && activeReadingSetId);
  const canSave = passages.length > 0 && activeSubjectId;
  const canRollback = passages.length > 0 && hasUnsavedChanges;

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
              className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 sm:flex dark:text-emerald-400"
            >
              <BookOpen className="size-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold tracking-tight md:text-xl">{t("readingEditor.title")}</h1>
              {currentSubject && currentSet && (
                <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
                  <span className="min-w-0 max-w-full truncate">{currentSubject.name}</span>
                  <span aria-hidden="true">›</span>
                  <span className="sr-only">, </span>
                  <span className="min-w-0 max-w-full truncate">{currentSet.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="sr-only">, </span>
                  <span className="whitespace-nowrap">{countPassages(passages.length)}</span>
                  {hasUnsavedChanges && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="sr-only">, </span>
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-warning">
                        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                        {t("readingEditor.unsavedChanges")}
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
                disabled={!canSave || isSaving}
                pending={isSaving}
                pendingText={t("common.saving")}
                className={`h-11 flex-1 sm:flex-none md:h-9 ${accentButton}`}
              >
                <Save aria-hidden="true" />
                {t("readingEditor.saveChanges")}
              </Button>
              <EditorActionsMenu
                onExport={() =>
                  exportReadingToJSON(
                    passages,
                    `${currentSubject?.name || "reading"}.json`
                  )
                }
                onRollback={handleRollback}
                onClearAll={handleClearAll}
                canRollback={canRollback}
                hasMcqs={passages.length > 0}
                darkMode={darkMode}
              />
              <HowToImportModal category="reading" darkMode={darkMode} compact />
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6 pb-16 md:px-6">
        {/* No file selected */}
        {!hasFile && (
          <section
            aria-labelledby="reading-no-file-title"
            className="animate-in fade-in slide-in-from-bottom-2 rounded-2xl border border-dashed bg-card px-6 py-12 text-center duration-300 motion-reduce:animate-none sm:px-10"
          >
            <div className="mx-auto flex max-w-md flex-col items-center">
              <span
                aria-hidden="true"
                className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-warning/10 text-warning"
              >
                <FolderOpen className="size-7" />
              </span>
              <h2 id="reading-no-file-title" className="text-xl font-semibold tracking-tight">
                {t("readingEditor.noFileTitle")}
              </h2>
              <p className="mt-2 text-pretty text-sm text-muted-foreground">
                {t("readingEditor.noFileBody")}
              </p>
              {onBack && (
                <Button variant="outline" onClick={handleBack} className="mt-6 h-11 md:h-9">
                  <ArrowLeft aria-hidden="true" />
                  {t("readingEditor.backToDashboard")}
                </Button>
              )}
            </div>
          </section>
        )}

        {/* Empty state */}
        {isEmptyState && hasFile && (
          <section
            aria-labelledby="reading-empty-title"
            className="animate-in fade-in slide-in-from-bottom-2 rounded-2xl border border-dashed bg-card px-6 py-12 text-center duration-300 motion-reduce:animate-none sm:px-10"
          >
            <div className="mx-auto flex max-w-md flex-col items-center">
              <span
                aria-hidden="true"
                className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              >
                <FileJson className="size-7" />
              </span>
              <h2 id="reading-empty-title" className="text-xl font-semibold tracking-tight">
                {t("readingEditor.emptyTitle")}
              </h2>
              <p className="mt-2 text-pretty text-sm text-muted-foreground">
                {t("readingEditor.emptyBody")}
              </p>

              <div className="mt-6 grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-center">
                <Button onClick={openFilePicker} className={`h-11 md:h-9 ${accentButton}`}>
                  <Upload aria-hidden="true" />
                  {t("readingEditor.importJsonFile")}
                </Button>
                <Button variant="outline" onClick={handleAddManualPassage} className="h-11 md:h-9">
                  <Plus aria-hidden="true" />
                  {t("readingEditor.addManually")}
                </Button>
                <Button variant="outline" onClick={handleLoadExample} className="h-11 md:h-9">
                  <Sparkles aria-hidden="true" />
                  {t("readingEditor.loadExample")}
                </Button>
              </div>
              <div className="mt-3">
                <HowToImportModal category="reading" darkMode={darkMode} />
              </div>
            </div>
          </section>
        )}

        {/* Main editor content */}
        {!isEmptyState && (
          <div className="space-y-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-start">
              <div className="min-w-0 flex-1">
                <SearchReading
                  passages={passages}
                  onFilterChange={setFilteredPassages}
                  darkMode={darkMode}
                />
              </div>
              <div className="flex gap-2 md:shrink-0">
                <Button
                  onClick={handleAddManualPassage}
                  className={`h-11 flex-1 md:h-9 md:flex-none ${accentButton}`}
                >
                  <Plus aria-hidden="true" />
                  {t("readingEditor.addPassage")}
                </Button>
                <Button
                  variant="outline"
                  onClick={openFilePicker}
                  className="h-11 flex-1 md:h-9 md:flex-none"
                >
                  <Upload aria-hidden="true" />
                  {t("readingEditor.import")}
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
                  {t("readingEditor.visualEditor")}
                </TabsTrigger>
                <TabsTrigger value="json">
                  <Braces aria-hidden="true" />
                  {t("readingEditor.jsonEditor")}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="guided" className="mt-4 space-y-4">
                <ReadingStructuredEditor
                  passages={passages}
                  onChange={setPassages}
                  displayedPassages={filteredPassages}
                  darkMode={darkMode}
                />
              </TabsContent>

              <TabsContent value="json" className="mt-4">
                <ReadingJSONEditor
                  passages={passages}
                  onChange={setPassages}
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
            <AlertDialogTitle>{t("readingEditor.saveDialogTitle", { passages: countPassages(passages.length) })}</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {rich(t("readingEditor.saveDialogBody"), {
                location: (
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
              className={`h-11 md:h-9 ${accentButton}`}
            >
              {t("common.save")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reuse ImportBehaviorModal from MCQ */}
      <ImportBehaviorModal
        open={showImportBehavior}
        onOpenChange={setShowImportBehavior}
        newMcqs={pendingImportPassages}
        existingMcqCount={passages.length}
        onConfirm={handleImportBehavior}
        darkMode={darkMode}
        formatCount={countPassages}
      />

      <AlertDialog
        open={showUnsavedDialog}
        onOpenChange={setShowUnsavedDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("readingEditor.leaveTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("readingEditor.leaveBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{t("readingEditor.stay")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmNavigation}
              className="h-11 bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 md:h-9 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40"
            >
              {t("readingEditor.leaveConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
