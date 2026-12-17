"use client";

import { useState, useEffect, useMemo } from "react";
import { BookOpen, FileJson, FolderOpen, Plus, Sparkles, Upload } from "lucide-react";
import { useSubjects } from "@/lib/subject-context";
import { Button } from "@/components/ui/button";
import { ReadingStructuredEditor } from "./reading-structured-editor";
import { ReadingJSONEditor } from "./reading-json-editor";
import { blankPassage } from "./reading-passage-editor";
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
import { parseReadingJSONFile, exportReadingToJSON } from "@/lib/reading-file-handler";
import { saveErrorMessage } from "@/lib/save-error";
import { toast } from "sonner";
import { validateReadingPassages } from "@/lib/reading-validation";
import { isSetContentLoaded } from "@/lib/set-meta";
import type { ReadingPassage } from "@/lib/types";
import {
  areListsEqual,
  formatErrorList,
  getPayloadSizeError,
  multilineToast,
  useUnsavedChangesWarning,
} from "@/lib/editor-utils";
import { truncateName } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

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

interface ReadingEditorPageProps {
  /** Kept for the route pages; the editor now stays open after saving. */
  onReadingLoaded?: () => void;
  darkMode: boolean;
  onBack?: () => void;
}

export function ReadingEditorPage({ darkMode, onBack }: ReadingEditorPageProps) {
  const t = useT();
  /** "1 passage", "4 passages" */
  const countPassages = (n: number) => t("readingEditor.passageCount", { count: n });
  const { subjects, activeSubjectId, activeReadingSetId, getReadingSet, updateReadingSet, createReadingSet, setActiveReadingSet, readingSets } = useSubjects();
  const [passages, setPassages] = useState<ReadingPassage[]>([]);
  const [lastValidPassages, setLastValidPassages] = useState<ReadingPassage[]>([]);
  const [view, setView] = useState<EditorView>("visual");
  const [importOpen, setImportOpen] = useState(false);
  // Set when the page was opened for "Create with AI" or "Paste" (?import=ai|paste).
  const [importFlow, setImportFlow] = useState<ImportFlow | undefined>(undefined);
  const [pendingImportPassages, setPendingImportPassages] = useState<ReadingPassage[]>([]);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const selection = useEditorSelection(passages);

  const currentSubject = subjects.find((s) => s.id === activeSubjectId);
  const currentSet = getReadingSet(activeSubjectId, activeReadingSetId);
  const contentLoaded = !currentSet || isSetContentLoaded(currentSet);
  // Cheap: unchanged items share references, so only edited ones are compared.
  const hasUnsavedChanges = useMemo(() => !areListsEqual(passages, lastValidPassages), [passages, lastValidPassages]);

  // Warn before a refresh or tab close loses unsaved edits.
  useUnsavedChangesWarning(hasUnsavedChanges);
  useImportFromUrl(Boolean(activeSubjectId && activeReadingSetId && currentSet) && contentLoaded, (flow) => {
    setImportFlow(flow === "file" ? undefined : flow);
    setImportOpen(true);
  });

  useEffect(() => {
    if (activeSubjectId && activeReadingSetId) {
      const subjectSet = getReadingSet(activeSubjectId, activeReadingSetId);
      if (subjectSet) {
        const passagesWithIds = ensureUniqueIds(subjectSet.passages);
        setPassages(passagesWithIds);
        setLastValidPassages(passagesWithIds);
      }
    } else {
      setPassages([]);
      setLastValidPassages([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSubjectId, activeReadingSetId, readingSets]);

  const handleImportFile = async (file: File) => {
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
        setImportOpen(false);
        toast.success(t("readingEditor.addedNotSaved", { passages: countPassages(passagesWithIds.length) }));
        return;
      }
      setPendingImportPassages(passagesWithIds);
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

  const handleImportBehavior = async (behavior: ImportBehavior, newSetName?: string) => {
    if (behavior === "new" && activeSubjectId) {
      const defaultName = newSetName?.trim() || t("readingEditor.newSetName");
      const sizeError = getPayloadSizeError(pendingImportPassages, undefined, t);
      if (sizeError) {
        // Shown in the import dialog, which stays open.
        throw new Error(sizeError);
      }
      let newId: string;
      try {
        newId = await createReadingSet(activeSubjectId, defaultName, pendingImportPassages);
      } catch (error) {
        // Shown in the import dialog, which stays open so the user can retry.
        throw new Error(saveErrorMessage(error, t("readingEditor.createFailed", { name: truncateName(defaultName) })));
      }

      setActiveReadingSet(newId);
      setPassages(pendingImportPassages);
      toast.success(t("readingEditor.created", { name: truncateName(defaultName), passages: countPassages(pendingImportPassages.length) }));
    } else if (behavior === "override") {
      setPassages(pendingImportPassages);
      toast.success(t("readingEditor.importReplaced", { passages: countPassages(pendingImportPassages.length) }));
    } else {
      const combined = [...passages, ...pendingImportPassages];
      setPassages(combined);
      toast.success(t("readingEditor.importAdded", { passages: countPassages(pendingImportPassages.length), total: combined.length }));
    }
    setPendingImportPassages([]);
  };

  const handleClearAll = () => {
    // Only clears the editor: the saved file changes when the user saves.
    const previous = passages;
    setPassages([]);
    toast.success(t("readingEditor.cleared", { passages: countPassages(previous.length) }), {
      action: {
        label: t("readingEditor.undo"),
        onClick: () => setPassages(previous),
      },
    });
  };

  const handleSave = async () => {
    if (!canSave || isSaving) return;
    if (!activeSubjectId || !activeReadingSetId) {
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
      // Open the first passage that needs fixing.
      const first = passages[validation.errors[0]?.passageIndex ?? -1];
      if (first) {
        setView("visual");
        selection.select(first.id);
      }
      return;
    }

    const sizeError = getPayloadSizeError(passages, undefined, t);
    if (sizeError) {
      toast.error(sizeError);
      return;
    }

    setIsSaving(true);
    const sent = passages;
    try {
      await updateReadingSet(activeSubjectId, activeReadingSetId, sent);
      setLastValidPassages(sent);
      toast.success(
        currentSet?.name
          ? t("readingEditor.savedTo", { passages: countPassages(sent.length), name: truncateName(currentSet.name) })
          : t("readingEditor.saved", { passages: countPassages(sent.length) })
      );
    } catch (error) {
      toast.error(saveErrorMessage(error, t("readingEditor.saveFailed")));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRollback = () => {
    setPassages(lastValidPassages);
    toast.success(t("readingEditor.reverted"));
  };

  const handleLoadExample = () => {
    const example: ReadingPassage[] = [{
      id: generateUniqueId(),
      header: "Example Passage",
      content: "This is a [blank] passage.",
      questions: [{
        id: generateUniqueId(),
        text: "This is a [blank] passage.",
        answer: "sample",
        options: ["sample", "real"]
      }],
      globalOptions: ["sample", "real"]
    }];
    setPassages(example);
    toast.success(t("readingEditor.exampleLoaded"));
  };

  const isEmptyState = passages.length === 0;
  const hasFile = Boolean(activeSubjectId && activeReadingSetId);
  const canSave = Boolean(activeSubjectId) && passages.length > 0 && hasUnsavedChanges;

  const handleAdd = () => {
    if (!hasFile || !contentLoaded) return;
    const passage = blankPassage();
    setPassages((prev) => [...prev, passage]);
    setView("visual");
    selection.select(passage.id, { focus: true });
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
      accent="emerald"
      icon={BookOpen}
      title={t("readingEditor.title")}
      subjectName={currentSubject?.name}
      setName={currentSet?.name}
      countLabel={hasFile ? countPassages(passages.length) : undefined}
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
            onExport={() => exportReadingToJSON(passages, `${currentSubject?.name || "reading"}.json`)}
            onRollback={handleRollback}
            onClearAll={handleClearAll}
            canRollback={hasUnsavedChanges}
            hasMcqs={passages.length > 0}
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
          title={t("readingEditor.noFileTitle")}
          body={t("readingEditor.noFileBody")}
        >
          {onBack && (
            <Button variant="outline" onClick={handleBack} className="mt-6 h-11 lg:h-9">
              {t("readingEditor.backToDashboard")}
            </Button>
          )}
        </EditorEmptyState>
      ) : isEmptyState ? (
        <EditorEmptyState
          icon={FileJson}
          iconClassName="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          title={t("readingEditor.emptyTitle")}
          body={t("readingEditor.emptyBody")}
        >
          <div className="mt-6 grid w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-center">
            <Button onClick={handleAdd} className={`h-11 lg:h-9 ${ACCENT.emerald.button}`}>
              <Plus aria-hidden="true" />
              {t("readingEditor.addPassage")}
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)} className="h-11 lg:h-9">
              <Upload aria-hidden="true" />
              {t("readingEditor.importJsonFile")}
            </Button>
            <Button variant="outline" onClick={handleLoadExample} className="h-11 lg:h-9">
              <Sparkles aria-hidden="true" />
              {t("readingEditor.loadExample")}
            </Button>
          </div>
        </EditorEmptyState>
      ) : view === "json" ? (
        <div className="mx-auto max-w-5xl px-3 py-4 sm:px-6">
          <ReadingJSONEditor passages={passages} onChange={setPassages} darkMode={darkMode} />
        </div>
      ) : (
        <ReadingStructuredEditor
          passages={passages}
          onChange={setPassages}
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
        category="reading"
        onFile={handleImportFile}
        pendingItems={pendingImportPassages}
        existingCount={passages.length}
        formatCount={countPassages}
        onConfirm={handleImportBehavior}
        onDiscardPending={() => setPendingImportPassages([])}
      />

      <LeaveEditorDialog
        open={showUnsavedDialog}
        onOpenChange={setShowUnsavedDialog}
        onConfirm={() => {
          setShowUnsavedDialog(false);
          onBack?.();
        }}
        title={t("readingEditor.leaveTitle")}
        body={t("readingEditor.leaveBody")}
        stayLabel={t("readingEditor.stay")}
        leaveLabel={t("readingEditor.leaveConfirm")}
      />
    </EditorShell>
  );
}
