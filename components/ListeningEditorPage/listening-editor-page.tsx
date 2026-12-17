"use client";

import { useState, useEffect, useMemo } from "react";
import { FolderOpen, Headphones, Plus, Sparkles, Upload } from "lucide-react";
import { useSubjects } from "@/lib/subject-context";
import { Button } from "@/components/ui/button";
import { ListeningStructuredEditor, blankWord } from "./listening-structured-editor";
import { ListeningJSONEditor } from "./listening-json-editor";
import { EditorActionsMenu } from "@/components/MCQEditorPage/editor-actions-menu";
import type { ImportBehavior } from "@/components/MCQEditorPage/import-behavior-modal";
import {
  ACCENT,
  EditorEmptyState,
  EditorShell,
  LeaveEditorDialog,
  useEditorShortcuts,
  type EditorView,
  useImportFromUrl,
} from "@/components/editor/editor-shell";
import { useEditorSelection } from "@/components/editor/editor-split";
import { ImportSheet } from "@/components/editor/import-sheet";
import type { ImportFlow } from "@/components/ai-import/create-with-ai";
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
import { isSetContentLoaded } from "@/lib/set-meta";
import type { ListeningQuestion } from "@/lib/types";
import { truncateName } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

const ensureUniqueIds = (questions: ListeningQuestion[]): ListeningQuestion[] => {
  const seenIds = new Set<string>();
  return questions.map((q) => {
    if (!q.id || seenIds.has(q.id)) {
      const newId = crypto.randomUUID();
      seenIds.add(newId);
      return { ...q, id: newId };
    }
    seenIds.add(q.id);
    return q;
  });
};

interface ListeningEditorPageProps {
  /** Kept for the route pages; the editor now stays open after saving. */
  onLoaded?: () => void;
  darkMode: boolean;
  onBack?: () => void;
}

export function ListeningEditorPage({ darkMode, onBack }: ListeningEditorPageProps) {
  const t = useT();
  /** "1 word", "30 words" */
  const countWords = (n: number) => t("listeningEditor.wordCount", { count: n });
  const { subjects, activeSubjectId, activeListeningSetId, getListeningSet, updateListeningSet, createListeningSet, setActiveListeningSet } = useSubjects();
  const [questions, setQuestions] = useState<ListeningQuestion[]>([]);
  const [lastValidQuestions, setLastValidQuestions] = useState<ListeningQuestion[]>([]);
  const [view, setView] = useState<EditorView>("visual");
  const [importOpen, setImportOpen] = useState(false);
  // Set when the page was opened for "Create with AI" or "Paste" (?import=ai|paste).
  const [importFlow, setImportFlow] = useState<ImportFlow | undefined>(undefined);
  const [pendingImportQuestions, setPendingImportQuestions] = useState<ListeningQuestion[]>([]);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const selection = useEditorSelection(questions);

  const currentSubject = subjects.find((s) => s.id === activeSubjectId);
  const currentSet = getListeningSet(activeSubjectId, activeListeningSetId);
  const contentLoaded = !currentSet || isSetContentLoaded(currentSet);
  // Cheap: unchanged items share references, so only edited ones are compared.
  const hasUnsavedChanges = useMemo(() => !areListsEqual(questions, lastValidQuestions), [questions, lastValidQuestions]);

  // Warn before a refresh or tab close loses unsaved edits.
  useUnsavedChangesWarning(hasUnsavedChanges);
  useImportFromUrl(Boolean(activeSubjectId && activeListeningSetId && currentSet) && contentLoaded, (flow) => {
    setImportFlow(flow === "file" ? undefined : flow);
    setImportOpen(true);
  });

  // Reloads when another file is opened, or once its content has loaded.
  // (Not on every save: the saved list is applied below, keeping edits made while saving.)
  useEffect(() => {
    if (activeSubjectId && activeListeningSetId) {
      const subjectSet = getListeningSet(activeSubjectId, activeListeningSetId);
      if (subjectSet) {
        const withIds = ensureUniqueIds(subjectSet.questions);
        setQuestions(withIds);
        setLastValidQuestions(withIds);
      }
    } else {
      setQuestions([]);
      setLastValidQuestions([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSubjectId, activeListeningSetId, contentLoaded]);

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed) && parsed.length > 0) {
        if ("opts" in parsed[0] || "options" in parsed[0]) {
          toast.error(t("listeningEditor.mcqFile"));
          return;
        }
        if ("header" in parsed[0] || "content" in parsed[0]) {
          toast.error(t("listeningEditor.readingFile"));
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
        setImportOpen(false);
        toast.success(t("listeningEditor.addedNotSaved", { words: countWords(withIds.length) }));
        return;
      }
      setPendingImportQuestions(withIds);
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
  };

  const handleImportBehavior = async (behavior: ImportBehavior, newSetName?: string) => {
    if (behavior === "new" && activeSubjectId) {
      const defaultName = newSetName?.trim() || t("listeningEditor.newSetName");
      const sizeError = getPayloadSizeError(withoutInlineImages(pendingImportQuestions), t("listeningEditor.sizeHint"), t);
      if (sizeError) {
        // Shown in the import dialog, which stays open.
        throw new Error(sizeError);
      }
      let newId: string;
      try {
        newId = await createListeningSet(activeSubjectId, defaultName, pendingImportQuestions);
      } catch (error) {
        // Shown in the import dialog, which stays open so the user can retry.
        throw new Error(saveErrorMessage(error, t("listeningEditor.createFailed", { name: truncateName(defaultName) })));
      }
      setActiveListeningSet(newId);
      setQuestions(pendingImportQuestions);
      toast.success(t("listeningEditor.created", { name: truncateName(defaultName), words: countWords(pendingImportQuestions.length) }));
    } else if (behavior === "override") {
      setQuestions(pendingImportQuestions);
      toast.success(t("listeningEditor.importReplaced", { words: countWords(pendingImportQuestions.length) }));
    } else {
      const combined = [...questions, ...pendingImportQuestions];
      setQuestions(combined);
      toast.success(t("listeningEditor.importAdded", { words: countWords(pendingImportQuestions.length), total: combined.length }));
    }
    setPendingImportQuestions([]);
  };

  const handleClearAll = () => {
    // Only clears the editor: the saved file changes when the user saves.
    const previous = questions;
    setQuestions([]);
    toast.success(t("listeningEditor.cleared", { words: countWords(previous.length) }), {
      action: {
        label: t("listeningEditor.undo"),
        onClick: () => setQuestions(previous),
      },
    });
  };

  const handleSave = async () => {
    if (!canSave || isSaving) return;
    if (!activeSubjectId || !activeListeningSetId) {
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
      // Open the first word that needs fixing.
      const first = questions[validation.errors[0]?.questionIndex ?? -1];
      if (first) {
        setView("visual");
        selection.select(first.id);
      }
      return;
    }

    // Vercel rejects request bodies over 4.5 MB, so check before trying to save.
    const sizeError = getPayloadSizeError(withoutInlineImages(questions), t("listeningEditor.sizeHint"), t);
    if (sizeError) {
      toast.error(sizeError);
      return;
    }

    setIsSaving(true);
    try {
      // New images are uploaded to Storage while saving. Swap only those image
      // values into the current list: edits made while saving are kept.
      const sent = questions;
      const { content: hosted } = await hostInlineImages(sent);
      // Images that couldn't be uploaded stay inline: the file may now be too big to send.
      const hostedSizeError = getPayloadSizeError(hosted, t("listeningEditor.sizeHint"), t);
      if (hostedSizeError) {
        toast.error(hostedSizeError);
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
      }
      setLastValidQuestions(saved);
      toast.success(
        currentSet?.name
          ? t("listeningEditor.savedTo", { words: countWords(sent.length), name: truncateName(currentSet.name) })
          : t("listeningEditor.saved", { words: countWords(sent.length) })
      );
    } catch (error) {
      toast.error(saveErrorMessage(error, t("listeningEditor.saveFailed")));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRollback = () => {
    setQuestions(lastValidQuestions);
    toast.success(t("listeningEditor.reverted"));
  };

  const handleLoadExample = () => {
    setQuestions([{ id: crypto.randomUUID(), q: "Example Word", a: "Example Translation" }]);
    toast.success(t("listeningEditor.exampleLoaded"));
  };

  const isEmptyState = questions.length === 0;
  const hasFile = Boolean(activeSubjectId && activeListeningSetId);
  const canSave = questions.length > 0 && hasUnsavedChanges;

  const handleAdd = () => {
    if (!hasFile || !contentLoaded) return;
    const word = blankWord();
    setQuestions((prev) => [...prev, word]);
    setView("visual");
    selection.select(word.id, { focus: true });
  };

  useEditorShortcuts({ onSave: () => void handleSave(), onAdd: handleAdd });

  const handleBack = () => {
    if (hasUnsavedChanges) {
      setShowUnsavedDialog(true);
    } else {
      onBack?.();
    }
  };

  return (
    <EditorShell
      accent="violet"
      icon={Headphones}
      title={t("listeningEditor.title")}
      subjectName={currentSubject?.name}
      setName={currentSet?.name}
      countLabel={hasFile ? countWords(questions.length) : undefined}
      hasUnsavedChanges={hasUnsavedChanges}
      onBack={handleBack}
      onSave={() => void handleSave()}
      canSave={canSave}
      isSaving={isSaving}
      view={isEmptyState ? undefined : view}
      onViewChange={isEmptyState ? undefined : setView}
      loading={hasFile && !contentLoaded}
      className="z-50"
      menu={
        hasFile ? (
          <EditorActionsMenu
            onImport={() => setImportOpen(true)}
            onExport={() => void exportListeningToJSON(questions, `${currentSubject?.name || "listening"}.json`)}
            onRollback={handleRollback}
            onClearAll={handleClearAll}
            canRollback={hasUnsavedChanges}
            hasMcqs={questions.length > 0}
            darkMode={darkMode}
            view={view}
            onViewChange={setView}
          />
        ) : undefined
      }
    >
      {!hasFile ? (
        <EditorEmptyState
          icon={FolderOpen}
          iconClassName="bg-warning/10 text-warning"
          title={t("listeningEditor.noFileTitle")}
          body={t("listeningEditor.noFileBody")}
        >
          <Button variant="outline" onClick={handleBack} className="mt-6 h-11 lg:h-9">
            {t("listeningEditor.backToDashboard")}
          </Button>
        </EditorEmptyState>
      ) : isEmptyState ? (
        <EditorEmptyState
          icon={Headphones}
          iconClassName="bg-violet-500/10 text-violet-600 dark:text-violet-400"
          title={t("listeningEditor.emptyTitle")}
          body={t("listeningEditor.emptyBody")}
        >
          <div className="mt-6 grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-center">
            <Button onClick={handleAdd} className={`h-11 lg:h-9 ${ACCENT.violet.button}`}>
              <Plus aria-hidden="true" />
              {t("listeningEditor.addWord")}
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)} className="h-11 lg:h-9">
              <Upload aria-hidden="true" />
              {t("listeningEditor.importJsonFile")}
            </Button>
            <Button variant="outline" onClick={handleLoadExample} className="h-11 lg:h-9">
              <Sparkles aria-hidden="true" />
              {t("listeningEditor.loadExample")}
            </Button>
          </div>
        </EditorEmptyState>
      ) : view === "json" ? (
        <div className="mx-auto max-w-5xl px-3 py-4 sm:px-6">
          <ListeningJSONEditor questions={questions} onChange={setQuestions} darkMode={darkMode} />
        </div>
      ) : (
        <ListeningStructuredEditor
          questions={questions}
          onChange={setQuestions}
          darkMode={darkMode}
          selectedId={selection.selectedId}
          onSelect={selection.select}
          mobileView={selection.mobileView}
          onMobileViewChange={selection.setMobileView}
          focusId={selection.focusId}
          onAdd={handleAdd}
        />
      )}

      <ImportSheet
        open={importOpen}
        onOpenChange={(isOpen) => {
          setImportOpen(isOpen);
          // Opened again from the menu: start from the choices.
          if (!isOpen) setImportFlow(undefined);
        }}
        initialFlow={importFlow}
        category="Audio Flashcard"
        onFile={handleImportFile}
        pendingItems={pendingImportQuestions}
        existingCount={questions.length}
        formatCount={countWords}
        onConfirm={handleImportBehavior}
        onDiscardPending={() => setPendingImportQuestions([])}
      />

      <LeaveEditorDialog
        open={showUnsavedDialog}
        onOpenChange={setShowUnsavedDialog}
        onConfirm={() => {
          setShowUnsavedDialog(false);
          onBack?.();
        }}
        title={t("listeningEditor.leaveTitle")}
        body={t("listeningEditor.leaveBody")}
        stayLabel={t("listeningEditor.stay")}
        leaveLabel={t("listeningEditor.leaveConfirm")}
      />
    </EditorShell>
  );
}
