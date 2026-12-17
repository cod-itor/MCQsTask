"use client";

import type React from "react";
import { useCallback, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { QuestionForm, indexToLetter } from "./question-editor";
import { SearchMcqs } from "./search-mcqs";
import { EditorSplit, moveItem, removeWithUndo, type MobileView } from "@/components/editor/editor-split";
import { useT } from "@/lib/i18n/client";
import type { MCQ } from "@/lib/types";

interface MCQStructuredEditorProps {
  mcqs: MCQ[];
  onChange: React.Dispatch<React.SetStateAction<MCQ[]>>;
  darkMode: boolean;
  selectedId: string | null;
  onSelect: (id: string, options?: { open?: boolean }) => void;
  mobileView: MobileView;
  onMobileViewChange: (view: MobileView) => void;
  /** Question to focus when it opens (just added). */
  focusId: string | null;
  onAdd: () => void;
}

/** Question list (with search) and the selected question's form, edited in place. */
export function MCQStructuredEditor({
  mcqs,
  onChange,
  darkMode,
  selectedId,
  onSelect,
  mobileView,
  onMobileViewChange,
  focusId,
  onAdd,
}: MCQStructuredEditorProps) {
  const t = useT();
  const [filtered, setFiltered] = useState<MCQ[]>(mcqs);

  const updateOne = useCallback(
    (next: MCQ) => onChange((prev) => prev.map((m) => (m.id === next.id ? next : m))),
    [onChange]
  );

  return (
    <EditorSplit
      accent="blue"
      items={mcqs}
      displayed={filtered}
      selectedId={selectedId}
      onSelect={onSelect}
      mobileView={mobileView}
      onMobileViewChange={onMobileViewChange}
      search={<SearchMcqs mcqs={mcqs} onFilterChange={setFiltered} darkMode={darkMode} />}
      listLabel={t("editorUi.questionsList")}
      itemName={(n) => t("editorUi.questionN", { number: n })}
      renderRow={(mcq) => (
        <>
          <span className="line-clamp-2 text-sm font-medium break-words text-foreground">
            {mcq.q.trim() || <span className="text-muted-foreground italic">{t("mcqEditor.untitledQuestion")}</span>}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-medium text-success">
              <CheckCircle2 className="size-3" aria-hidden="true" />
              {t("mcqEditor.answerLabel", { label: indexToLetter(mcq.answer) })}
            </span>
            <span>{t("mcqEditor.optionCount", { count: mcq.opts.length })}</span>
          </span>
        </>
      )}
      renderDetail={(mcq) => <QuestionForm key={mcq.id} value={mcq} onChange={updateOne} autoFocus={focusId === mcq.id} />}
      addLabel={t("mcqEditor.addQuestion")}
      onAdd={onAdd}
      onRemove={(id, number) =>
        removeWithUndo(onChange, mcqs, id, t("editorUi.removedQuestion", { number }), t("mcqEditor.undo"))
      }
      onMove={(id, direction) => moveItem(onChange, id, direction)}
      noMatchTitle={t("mcqEditor.noMatchTitle")}
      noMatchBody={t("mcqEditor.noMatchBody")}
    />
  );
}
