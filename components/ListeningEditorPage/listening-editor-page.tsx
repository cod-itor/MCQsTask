"use client";

import type React from "react";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  Braces,
  FolderOpen,
  Headphones,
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
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ListeningStructuredEditor } from "./listening-structured-editor";
import { ListeningJSONEditor } from "./listening-json-editor";
import { ImportBehaviorModal } from "@/components/MCQEditorPage/import-behavior-modal";
import { EditorActionsMenu } from "@/components/MCQEditorPage/editor-actions-menu";
import { HowToImportModal } from "@/components/how-to-import-modal";
import { SearchListening } from "./search-listening";
import { parseListeningJSONFile, exportListeningToJSON } from "@/lib/listening-file-handler";
import { saveErrorMessage } from "@/lib/save-error";
import { toast } from "sonner";
import { IMAGE_KEYS, replaceImageValues, withoutInlineImages } from "@/lib/image-storage";
import { hostInlineImages } from "@/lib/image-upload";
import {
  areListsEqual,
  formatErrorList,
  getPayloadSizeError,
  multilineToast,
  useUnsavedChangesWarning,
} from "@/lib/editor-utils";
import { validateListeningQuestions } from "@/lib/listening-validation";
import type { ListeningQuestion } from "@/lib/types";
import { truncateName } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";

const generateUniqueId = () => crypto.randomUUID();

const ensureUniqueIds = (questions: ListeningQuestion[]): ListeningQuestion[] => {
  const seenIds = new Set<string>();
  return questions.map((q) => {
    if (!q.id || seenIds.has(q.id)) {
      const newId = generateUniqueId();
      seenIds.add(newId);
      return { ...q, id: newId };
    }
    seenIds.add(q.id);
    return q;
  });
};

/** Listening accent: violet-600 keeps white text above 4.5:1 contrast. */
const accentButton = "bg-violet-600 text-white hover:bg-violet-700 dark:bg-violet-600 dark:hover:bg-violet-700";

interface ListeningEditorPageProps {
  onLoaded: () => void;
  darkMode: boolean;
  onBack?: () => void;
}

export function ListeningEditorPage({
  onLoaded,
  darkMode,
  onBack,
}: ListeningEditorPageProps) {
  const t = useT();
  /** "1 word", "30 words" */
  const countWords = (n: number) => t("listeningEditor.wordCount", { count: n });
  const { subjects, activeSubjectId, activeListeningSetId, getListeningSet, updateListeningSet, createListeningSet, setActiveListeningSet } = useSubjects();
  const [questions, setQuestions] = useState<ListeningQuestion[]>([]);
  const [filteredQuestions, setFilteredQuestions] = useState<ListeningQuestion[]>([]);
  const [lastValidQuestions, setLastValidQuestions] = useState<ListeningQuestion[]>([]);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [activeTab, setActiveTab] = useState<"guided" | "json">("guided");
  const [showImportBehavior, setShowImportBehavior] = useState(false);
  const [pendingImportQuestions, setPendingImportQuestions] = useState<ListeningQuestion[]>([]);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentSubject = subjects.find((s) => s.id === activeSubjectId);
  const currentSet = getListeningSet(activeSubjectId, activeListeningSetId);
  const hasUnsavedChanges = !areListsEqual(questions, lastValidQuestions);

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
    if (activeSubjectId && activeListeningSetId) {
      const subjectSet = getListeningSet(activeSubjectId, activeListeningSetId);
      if (subjectSet) {
        const withIds = ensureUniqueIds(subjectSet.questions);
        setQuestions(withIds);
        setFilteredQuestions(withIds);
        setLastValidQuestions(withIds);
      }
    } else {
      setQuestions([]);
      setFilteredQuestions([]);
      setLastValidQuestions([]);
    }
  }, [activeSubjectId, activeListeningSetId]);

  const openFilePicker = () => fileInputRef.current?.click();

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed) && parsed.length > 0) {
        if ("opts" in parsed[0] || "options" in parsed[0]) {
          toast.error(t("listeningEditor.mcqFile"));
          e.target.value = '';
          return;
        }
        if ("header" in parsed[0] || "content" in parsed[0]) {
          toast.error(t("listeningEditor.readingFile"));
          e.target.value = '';
          return;
        }
      }
    } catch {
      // Ignore JSON parse errors here; parseListeningJSONFile will catch and report them
    }

    const result = await parseListeningJSONFile(file, t);
    if (result.isValid && result.questions) {
      const withIds = ensureUniqueIds(result.questions);
      if (questions.length === 0) {
        // Nothing to replace or add to: just add the words.
        setQuestions(withIds);
        setFilteredQuestions(withIds);
        toast.success(t("listeningEditor.addedNotSaved", { words: countWords(withIds.length) }));
        e.target.value = ''; // allow importing the same file again
        return;
      }
      setPendingImportQuestions(withIds);
      setShowImportBehavior(true);
    } else {
      const errorDetails = formatErrorList(
        result.errors.map((e) =>
          e.questionIndex >= 0
            ? t("listeningEditor.errorInWord", { number: e.questionIndex + 1, message: e.message })
            : t("listeningEditor.errorInFile", { message: e.message })
        ),
        undefined,
        t
      );
      toast.error(t("listeningEditor.importFailed"), { description: errorDetails, ...multilineToast });
    }
    e.target.value = '';
  };

  const handleImportBehavior = async (behavior: "override" | "add" | "new", newSetName?: string) => {
    if (behavior === "new" && activeSubjectId) {
      const defaultName = newSetName?.trim() || t("listeningEditor.newSetName");
      const sizeError = getPayloadSizeError(withoutInlineImages(pendingImportQuestions), t("listeningEditor.sizeHint"), t);
      if (sizeError) {
        toast.error(sizeError);
        throw new Error(sizeError);
      }
      let newId: string;
      try {
        newId = await createListeningSet(activeSubjectId, defaultName, pendingImportQuestions);
      } catch (error) {
        toast.error(saveErrorMessage(error, t("listeningEditor.createFailed", { name: truncateName(defaultName) })));
        // Let the import dialog stay open so the user can retry.
        throw error;
      }
      setActiveListeningSet(newId);

      setQuestions(pendingImportQuestions);
      setFilteredQuestions(pendingImportQuestions);
      toast.success(t("listeningEditor.created", { name: truncateName(defaultName), words: countWords(pendingImportQuestions.length) }));
    } else if (behavior === "override") {
      setQuestions(pendingImportQuestions);
      setFilteredQuestions(pendingImportQuestions);
      toast.success(t("listeningEditor.importReplaced", { words: countWords(pendingImportQuestions.length) }));
    } else {
      const combined = [...questions, ...pendingImportQuestions];
      setQuestions(combined);
      setFilteredQuestions(combined);
      toast.success(t("listeningEditor.importAdded", { words: countWords(pendingImportQuestions.length), total: combined.length }));
    }
    setShowImportBehavior(false);
    setPendingImportQuestions([]);
  };

  const handleClearAll = () => {
    // Only clears the editor: the saved file changes when the user saves.
    const previous = questions;
    setQuestions([]);
    setFilteredQuestions([]);
    toast.success(t("listeningEditor.cleared", { words: countWords(previous.length) }), {
      action: {
        label: t("listeningEditor.undo"),
        onClick: () => {
          setQuestions(previous);
          setFilteredQuestions(previous);
        },
      },
    });
  };

  const handleSave = () => {
    if (!activeSubjectId) {
      toast.error(t("listeningEditor.selectSubject"));
      return;
    }

    const validation = validateListeningQuestions(questions, t);
    if (!validation.isValid) {
      const errorDetails = formatErrorList(
        validation.errors.map((e) => t("listeningEditor.errorInWord", { number: e.questionIndex + 1, message: e.message })),
        undefined,
        t
      );
      toast.error(t("listeningEditor.needsFixing"), { description: errorDetails, ...multilineToast });
      return;
    }

    // Vercel rejects request bodies over 4.5 MB, so check before trying to save.
    const sizeError = getPayloadSizeError(withoutInlineImages(questions), t("listeningEditor.sizeHint"), t);
    if (sizeError) {
      toast.error(sizeError);
      return;
    }

    setShowSaveDialog(true);
  };

  const confirmSave = async () => {
    if (!activeSubjectId || !activeListeningSetId) return;
    setIsSaving(true);
    try {
      // New images are uploaded to Storage while saving. Swap only those image
      // values into the current list: edits made while saving are kept.
      const sent = questions;
      const { content: hosted } = await hostInlineImages(sent);
      // Images that couldn't be uploaded stay inline: the file may now be too big to send.
      const sizeError = getPayloadSizeError(hosted, t("listeningEditor.sizeHint"), t);
      if (sizeError) {
        toast.error(sizeError);
        return;
      }
      const saved = await updateListeningSet(activeSubjectId, activeListeningSetId, hosted);
      const uploaded = new Map<string, string>();
      saved.forEach((item, i) => {
        const before = sent[i];
        if (!before) return;
        for (const key of IMAGE_KEYS) {
          const from = before[key];
          const to = item[key];
          if (typeof from === "string" && typeof to === "string" && from !== to) uploaded.set(from, to);
        }
      });
      if (uploaded.size > 0) {
        setQuestions((prev) => replaceImageValues(prev, uploaded));
        setFilteredQuestions((prev) => replaceImageValues(prev, uploaded));
      }
      setLastValidQuestions(saved);
      toast.success(
        currentSet?.name
          ? t("listeningEditor.savedTo", { words: countWords(questions.length), name: truncateName(currentSet.name) })
          : t("listeningEditor.saved", { words: countWords(questions.length) })
      );
      setShowSaveDialog(false);

      setTimeout(() => {
        onLoaded();
      }, 1500);
    } catch (error) {
      toast.error(saveErrorMessage(error, t("listeningEditor.saveFailed")));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRollback = () => {
    setQuestions(lastValidQuestions);
    setFilteredQuestions(lastValidQuestions);
    toast.success(t("listeningEditor.reverted"));
  };

  const handleLoadExample = () => {
    const example = [{
      id: generateUniqueId(),
      q: "Example Word",
      a: "Example Translation"
    }];
    setQuestions(example as ListeningQuestion[]);
    setFilteredQuestions(example as ListeningQuestion[]);
    toast.success(t("listeningEditor.exampleLoaded"));
  };

  const handleAddManual = () => {
    const newQ: ListeningQuestion = {
      id: generateUniqueId(),
      q: t("listeningEditor.newWord"),
    };
    const updated = [newQ, ...questions];
    setQuestions(updated);
    setFilteredQuestions(updated);
    toast.success(t("listeningEditor.wordAdded"));
    setActiveTab("guided");
  };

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

  const canSave = questions.length > 0 && hasUnsavedChanges;
  const canRollback = hasUnsavedChanges;
  const isEmptyState = questions.length === 0;
  const hasFile = Boolean(activeSubjectId && activeListeningSetId);

  return (
    <div className="fixed inset-0 z-50 overflow-x-hidden overflow-y-auto overscroll-contain bg-background text-foreground">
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
          <Button variant="ghost" onClick={handleBack} className="-ml-2 h-11 gap-1.5 px-3 md:h-9">
            <ArrowLeft aria-hidden="true" />
            {t("common.back")}
          </Button>
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span
              aria-hidden="true"
              className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 sm:flex dark:text-violet-400"
            >
              <Headphones className="size-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold tracking-tight md:text-xl">{t("listeningEditor.title")}</h1>
              {currentSubject && currentSet && (
                <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
                  <span className="min-w-0 max-w-full truncate">{currentSubject.name}</span>
                  <span aria-hidden="true">›</span>
                  <span className="sr-only">, </span>
                  <span className="min-w-0 max-w-full truncate">{currentSet.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="sr-only">, </span>
                  <span className="whitespace-nowrap">{countWords(questions.length)}</span>
                  {hasUnsavedChanges && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="sr-only">, </span>
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-warning">
                        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                        {t("listeningEditor.unsavedChanges")}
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
                {t("listeningEditor.saveChanges")}
              </Button>
              <EditorActionsMenu
                onExport={() =>
                  void exportListeningToJSON(
                    questions,
                    `${currentSubject?.name || "listening"}.json`
                  )
                }
                onRollback={handleRollback}
                onClearAll={handleClearAll}
                canRollback={canRollback}
                hasMcqs={questions.length > 0}
                darkMode={darkMode}
              />
              <HowToImportModal category="Audio Flashcard" darkMode={darkMode} compact />
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6 pb-16 md:px-6">
        {/* No file selected */}
        {!hasFile && (
          <section
            aria-labelledby="listening-no-file-title"
            className="animate-in fade-in slide-in-from-bottom-2 rounded-2xl border border-dashed bg-card px-6 py-12 text-center duration-300 motion-reduce:animate-none sm:px-10"
          >
            <div className="mx-auto flex max-w-md flex-col items-center">
              <span
                aria-hidden="true"
                className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-warning/10 text-warning"
              >
                <FolderOpen className="size-7" />
              </span>
              <h2 id="listening-no-file-title" className="text-xl font-semibold tracking-tight">
                {t("listeningEditor.noFileTitle")}
              </h2>
              <p className="mt-2 text-pretty text-sm text-muted-foreground">
                {t("listeningEditor.noFileBody")}
              </p>
              <Button variant="outline" onClick={handleBack} className="mt-6 h-11 md:h-9">
                <ArrowLeft aria-hidden="true" />
                {t("listeningEditor.backToDashboard")}
              </Button>
            </div>
          </section>
        )}

        {/* Empty state */}
        {isEmptyState && hasFile && (
          <section
            aria-labelledby="listening-empty-title"
            className="animate-in fade-in slide-in-from-bottom-2 rounded-2xl border border-dashed bg-card px-6 py-12 text-center duration-300 motion-reduce:animate-none sm:px-10"
          >
            <div className="mx-auto flex max-w-md flex-col items-center">
              <span
                aria-hidden="true"
                className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-600 dark:text-violet-400"
              >
                <Headphones className="size-7" />
              </span>
              <h2 id="listening-empty-title" className="text-xl font-semibold tracking-tight">
                {t("listeningEditor.emptyTitle")}
              </h2>
              <p className="mt-2 text-pretty text-sm text-muted-foreground">
                {t("listeningEditor.emptyBody")}
              </p>

              <div className="mt-6 grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-center">
                <Button onClick={openFilePicker} className={`h-11 md:h-9 ${accentButton}`}>
                  <Upload aria-hidden="true" />
                  {t("listeningEditor.importJsonFile")}
                </Button>
                <Button variant="outline" onClick={handleAddManual} className="h-11 md:h-9">
                  <Plus aria-hidden="true" />
                  {t("listeningEditor.addManually")}
                </Button>
                <Button variant="outline" onClick={handleLoadExample} className="h-11 md:h-9">
                  <Sparkles aria-hidden="true" />
                  {t("listeningEditor.loadExample")}
                </Button>
              </div>
              <div className="mt-3">
                <HowToImportModal category="Audio Flashcard" darkMode={darkMode} />
              </div>
            </div>
          </section>
        )}

        {/* Main editor content */}
        {!isEmptyState && (
          <div className="space-y-6">
            <div className="flex flex-col gap-3 md:flex-row md:items-start">
              <div className="min-w-0 flex-1">
                <SearchListening
                  questions={questions}
                  onFilterChange={setFilteredQuestions}
                  darkMode={darkMode}
                />
              </div>
              <div className="flex gap-2 md:shrink-0">
                <Button
                  onClick={handleAddManual}
                  className={`h-11 flex-1 md:h-9 md:flex-none ${accentButton}`}
                >
                  <Plus aria-hidden="true" />
                  {t("listeningEditor.addWord")}
                </Button>
                <Button
                  variant="outline"
                  onClick={openFilePicker}
                  className="h-11 flex-1 md:h-9 md:flex-none"
                >
                  <Upload aria-hidden="true" />
                  {t("listeningEditor.import")}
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
                  {t("listeningEditor.visualEditor")}
                </TabsTrigger>
                <TabsTrigger value="json">
                  <Braces aria-hidden="true" />
                  {t("listeningEditor.jsonEditor")}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="guided" className="mt-4 space-y-4">
                <ListeningStructuredEditor
                  questions={questions}
                  onChange={setQuestions}
                  displayedQuestions={filteredQuestions}
                  darkMode={darkMode}
                />
              </TabsContent>

              <TabsContent value="json" className="mt-4">
                <ListeningJSONEditor
                  questions={questions}
                  onChange={setQuestions}
                  darkMode={darkMode}
                />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </main>

      {/* Dialogs */}
      {/* Can't be dismissed (Escape, outside click) while the save is running. */}
      <AlertDialog
        open={showSaveDialog}
        onOpenChange={(open) => {
          if (!open && isSaving) return;
          setShowSaveDialog(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("listeningEditor.saveDialogTitle", { words: countWords(questions.length) })}</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {rich(t("listeningEditor.saveDialogBody"), {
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

      <ImportBehaviorModal
        open={showImportBehavior}
        onOpenChange={setShowImportBehavior}
        newMcqs={pendingImportQuestions}
        existingMcqCount={questions.length}
        onConfirm={handleImportBehavior}
        darkMode={darkMode}
        formatCount={countWords}
      />

      <AlertDialog
        open={showUnsavedDialog}
        onOpenChange={setShowUnsavedDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("listeningEditor.leaveTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("listeningEditor.leaveBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 md:h-9">{t("listeningEditor.stay")}</AlertDialogCancel>
            <Button
              onClick={confirmNavigation}
              variant="destructive"
              className="h-11 md:h-9"
            >
              {t("listeningEditor.leaveConfirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
