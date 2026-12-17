"use client";

import { useState, useEffect, useMemo } from "react";
import { FileJson, FolderOpen, ListChecks, Plus, Sparkles, Upload } from "lucide-react";
import { useSubjects } from "@/lib/subject-context";
import { Button } from "@/components/ui/button";
import { MCQStructuredEditor } from "./mcq-structured-editor";
import { MCQJSONEditor } from "./mcq-json-editor";
import { EditorActionsMenu } from "./editor-actions-menu";
import { blankMcq } from "./question-editor";
import type { ImportBehavior } from "./import-behavior-modal";
import {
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
import { parseJSONFile, exportMCQsToJSON } from "@/lib/mcq-file-handler";
import { saveErrorMessage } from "@/lib/save-error";
import { toast } from "sonner";
import { validateMCQs } from "@/lib/mcq-validation";
import { isSetContentLoaded } from "@/lib/set-meta";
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

// Ensure all MCQs have unique IDs
const ensureUniqueIds = (mcqs: MCQ[]): MCQ[] => {
  const seenIds = new Set<string>();
  return mcqs.map((mcq) => {
    if (!mcq.id || seenIds.has(mcq.id)) {
      const newId = crypto.randomUUID();
      seenIds.add(newId);
      return { ...mcq, id: newId };
    }
    seenIds.add(mcq.id);
    return mcq;
  });
};

interface MCQEditorPageProps {
  /** Kept for the route pages; the editor now stays open after saving. */
  onMcqsLoaded?: () => void;
  darkMode: boolean;
  onBack?: () => void;
  context?: "full" | "practice";
  currentQuestionIndex?: number;
}

export function MCQEditorPage({ darkMode, onBack }: MCQEditorPageProps) {
  const { subjects, activeSubjectId, activeMcqSetId, getMcqSet, updateMcqSet, createMcqSet, setActiveMcqSet, mcqSets } =
    useSubjects();
  const t = useT();
  /** "1 question", "12 questions" */
  const countQuestions = (n: number) => t("mcqEditor.questionCount", { count: n });
  const [mcqs, setMcqs] = useState<MCQ[]>([]);
  const [lastValidMcqs, setLastValidMcqs] = useState<MCQ[]>([]);
  const [view, setView] = useState<EditorView>("visual");
  const [importOpen, setImportOpen] = useState(false);
  // Set when the page was opened for "Create with AI" or "Paste" (?import=ai|paste).
  const [importFlow, setImportFlow] = useState<ImportFlow | undefined>(undefined);
  const [pendingImportMcqs, setPendingImportMcqs] = useState<MCQ[]>([]);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const selection = useEditorSelection(mcqs);

  const currentSubject = subjects.find((s) => s.id === activeSubjectId);
  const currentSet = getMcqSet(activeSubjectId, activeMcqSetId);
  const contentLoaded = !currentSet || isSetContentLoaded(currentSet);
  // Cheap: unchanged items share references, so only edited ones are compared.
  const hasUnsavedChanges = useMemo(() => !areListsEqual(mcqs, lastValidMcqs), [mcqs, lastValidMcqs]);

  // Warn before a refresh or tab close loses unsaved edits.
  useUnsavedChangesWarning(hasUnsavedChanges);
  useImportFromUrl(Boolean(activeSubjectId && activeMcqSetId && currentSet) && contentLoaded, (flow) => {
    setImportFlow(flow === "file" ? undefined : flow);
    setImportOpen(true);
  });

  useEffect(() => {
    if (activeSubjectId && activeMcqSetId) {
      const subjectSet = getMcqSet(activeSubjectId, activeMcqSetId);
      if (subjectSet) {
        const mcqsWithIds = ensureUniqueIds(subjectSet.mcqs);
        setMcqs(mcqsWithIds);
        setLastValidMcqs(mcqsWithIds);
      }
    } else {
      setMcqs([]);
      setLastValidMcqs([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSubjectId, activeMcqSetId, mcqSets]);

  const handleImportFile = async (file: File) => {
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
        setImportOpen(false);
        toast.success(t("mcqEditor.addedNotSaved", { count: mcqsWithIds.length }));
        return;
      }
      setPendingImportMcqs(mcqsWithIds);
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

  const handleImportBehavior = async (behavior: ImportBehavior, newSetName?: string) => {
    if (behavior === "new" && activeSubjectId) {
      const defaultName = newSetName?.trim() || t("mcqEditor.defaultSetName");
      const sizeError = getPayloadSizeError(pendingImportMcqs, undefined, t);
      if (sizeError) {
        // Shown in the import dialog, which stays open.
        throw new Error(sizeError);
      }
      let newId: string;
      try {
        newId = await createMcqSet(activeSubjectId, defaultName, pendingImportMcqs);
      } catch (error) {
        // Shown in the import dialog, which stays open so the user can retry.
        throw new Error(saveErrorMessage(error, t("mcqEditor.createFailed", { name: truncateName(defaultName) })));
      }

      setActiveMcqSet(newId);
      setMcqs(pendingImportMcqs);
      toast.success(t("mcqEditor.createdSet", { name: truncateName(defaultName), count: pendingImportMcqs.length }));
    } else if (behavior === "override") {
      setMcqs(pendingImportMcqs);
      toast.success(t("mcqEditor.importedReplaced", { count: pendingImportMcqs.length }));
    } else {
      const combined = [...mcqs, ...pendingImportMcqs];
      setMcqs(combined);
      toast.success(t("mcqEditor.importedAdded", { count: pendingImportMcqs.length, total: combined.length }));
    }
    setPendingImportMcqs([]);
  };

  const handleAdd = () => {
    if (!hasFile || !contentLoaded) return;
    const mcq = blankMcq();
    setMcqs((prev) => [...prev, mcq]);
    setView("visual");
    selection.select(mcq.id, { focus: true });
  };

  const handleClearAll = () => {
    // Only clears the editor: the saved file changes when the user saves.
    const previous = mcqs;
    setMcqs([]);
    toast.success(t("mcqEditor.removedAll", { count: previous.length }), {
      action: {
        label: t("mcqEditor.undo"),
        onClick: () => setMcqs(previous),
      },
    });
  };

  const handleSave = async () => {
    if (!canSave || isSaving) return;
    if (!activeSubjectId || !activeMcqSetId) {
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
      // Open the first question that needs fixing.
      const first = mcqs[validation.errors[0]?.mcqIndex ?? -1];
      if (first) {
        setView("visual");
        selection.select(first.id);
      }
      return;
    }

    const sizeError = getPayloadSizeError(mcqs, undefined, t);
    if (sizeError) {
      toast.error(sizeError);
      return;
    }

    setIsSaving(true);
    const sent = mcqs;
    try {
      await updateMcqSet(activeSubjectId, activeMcqSetId, sent);
      setLastValidMcqs(sent);
      toast.success(
        currentSet?.name
          ? t("mcqEditor.savedTo", { count: sent.length, name: truncateName(currentSet.name) })
          : t("mcqEditor.saved", { count: sent.length })
      );
    } catch (error) {
      toast.error(saveErrorMessage(error, t("mcqEditor.saveFailed")));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRollback = () => {
    setMcqs(lastValidMcqs);
    toast.success(t("mcqEditor.reverted"));
  };

  const handleLoadExample = () => {
    const example: MCQ[] = [
      {
        id: crypto.randomUUID(),
        q: "What is 2 + 2?",
        opts: ["3", "4", "5", "6"],
        answer: 1,
        explanation: "2 + 2 equals 4",
      },
    ];
    setMcqs(example);
    toast.success(t("mcqEditor.exampleLoaded"));
  };

  const isEmptyState = mcqs.length === 0;
  const hasFile = Boolean(activeSubjectId && activeMcqSetId);
  const canSave = Boolean(activeSubjectId) && mcqs.length > 0 && hasUnsavedChanges;
  const canRollback = hasUnsavedChanges;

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
      accent="blue"
      icon={ListChecks}
      title={t("mcqEditor.title")}
      subjectName={currentSubject?.name}
      setName={currentSet?.name}
      countLabel={hasFile ? countQuestions(mcqs.length) : undefined}
      hasUnsavedChanges={hasUnsavedChanges}
      onBack={onBack ? handleBack : undefined}
      onSave={() => void handleSave()}
      canSave={canSave}
      isSaving={isSaving}
      view={isEmptyState ? undefined : view}
      onViewChange={isEmptyState ? undefined : setView}
      loading={hasFile && !contentLoaded}
      menu={
        hasFile ? (
          <EditorActionsMenu
            onImport={() => setImportOpen(true)}
            onExport={() => exportMCQsToJSON(mcqs, `${currentSubject?.name || "mcqs"}.json`)}
            onRollback={handleRollback}
            onClearAll={handleClearAll}
            canRollback={canRollback}
            hasMcqs={mcqs.length > 0}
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
          title={t("mcqEditor.noFileTitle")}
          body={t("mcqEditor.noFileBody")}
        >
          {onBack && (
            <Button variant="outline" onClick={handleBack} className="mt-6 h-11 lg:h-9">
              {t("mcqEditor.backToDashboard")}
            </Button>
          )}
        </EditorEmptyState>
      ) : isEmptyState ? (
        <EditorEmptyState
          icon={FileJson}
          iconClassName="bg-blue-500/10 text-blue-600 dark:text-blue-400"
          title={t("mcqEditor.emptyTitle")}
          body={t("mcqEditor.emptyBody")}
        >
          <div className="mt-6 grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-center">
            <Button onClick={handleAdd} className="h-11 bg-blue-600 text-white hover:bg-blue-700 lg:h-9">
              <Plus aria-hidden="true" />
              {t("mcqEditor.addQuestion")}
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)} className="h-11 lg:h-9">
              <Upload aria-hidden="true" />
              {t("mcqEditor.importJsonFile")}
            </Button>
            <Button variant="outline" onClick={handleLoadExample} className="h-11 lg:h-9">
              <Sparkles aria-hidden="true" />
              {t("mcqEditor.loadExample")}
            </Button>
          </div>
        </EditorEmptyState>
      ) : view === "json" ? (
        <div className="mx-auto max-w-5xl px-3 py-4 sm:px-6">
          <MCQJSONEditor mcqs={mcqs} onChange={setMcqs} darkMode={darkMode} />
        </div>
      ) : (
        <MCQStructuredEditor
          mcqs={mcqs}
          onChange={setMcqs}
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
        category="mcq"
        onFile={handleImportFile}
        pendingItems={pendingImportMcqs}
        existingCount={mcqs.length}
        formatCount={countQuestions}
        onConfirm={handleImportBehavior}
        onDiscardPending={() => setPendingImportMcqs([])}
      />

      <LeaveEditorDialog
        open={showUnsavedDialog}
        onOpenChange={setShowUnsavedDialog}
        onConfirm={() => {
          setShowUnsavedDialog(false);
          onBack?.();
        }}
        title={t("mcqEditor.leaveTitle")}
        body={t("mcqEditor.leaveBody")}
        stayLabel={t("mcqEditor.stay")}
        leaveLabel={t("mcqEditor.leaveWithoutSaving")}
      />
    </EditorShell>
  );
}
