"use client";

import type React from "react";
import { useCallback, useState } from "react";
import { ListChecks } from "lucide-react";
import { ReadingPassageForm } from "./reading-passage-editor";
import { SearchReading } from "./search-reading";
import { EditorSplit, moveItem, removeWithUndo, type MobileView } from "@/components/editor/editor-split";
import type { ReadingPassage } from "@/lib/types";
import { useT } from "@/lib/i18n/client";

interface ReadingStructuredEditorProps {
  passages: ReadingPassage[];
  onChange: React.Dispatch<React.SetStateAction<ReadingPassage[]>>;
  darkMode: boolean;
  selectedId: string | null;
  onSelect: (id: string, options?: { open?: boolean }) => void;
  mobileView: MobileView;
  onMobileViewChange: (view: MobileView) => void;
  focusId: string | null;
  onAdd: () => void;
}

/** Passage list (with search) and the selected passage's form, edited in place. */
export function ReadingStructuredEditor({
  passages,
  onChange,
  darkMode,
  selectedId,
  onSelect,
  mobileView,
  onMobileViewChange,
  focusId,
  onAdd,
}: ReadingStructuredEditorProps) {
  const t = useT();
  const [filtered, setFiltered] = useState<ReadingPassage[]>(passages);

  const updateOne = useCallback(
    (next: ReadingPassage) => onChange((prev) => prev.map((p) => (p.id === next.id ? next : p))),
    [onChange]
  );

  return (
    <EditorSplit
      accent="emerald"
      items={passages}
      displayed={filtered}
      selectedId={selectedId}
      onSelect={onSelect}
      mobileView={mobileView}
      onMobileViewChange={onMobileViewChange}
      search={<SearchReading passages={passages} onFilterChange={setFiltered} darkMode={darkMode} />}
      listLabel={t("editorUi.passagesList")}
      itemName={(n) => t("editorUi.passageN", { number: n })}
      renderRow={(passage) => (
        <>
          <span className="line-clamp-2 text-sm font-medium break-words text-foreground">
            {passage.header.trim() || (
              <span className="text-muted-foreground italic">{t("readingEditor.untitledPassage")}</span>
            )}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <ListChecks className="size-3" aria-hidden="true" />
              {t("readingEditor.questionCount", { count: passage.questions.length })}
            </span>
            {(passage.globalOptions?.length ?? 0) > 0 && (
              <span>{t("readingEditor.globalOptionCount", { count: passage.globalOptions!.length })}</span>
            )}
          </span>
        </>
      )}
      renderDetail={(passage) => (
        <ReadingPassageForm key={passage.id} value={passage} onChange={updateOne} autoFocus={focusId === passage.id} />
      )}
      addLabel={t("readingEditor.addPassage")}
      onAdd={onAdd}
      onRemove={(id, number) =>
        removeWithUndo(onChange, passages, id, t("editorUi.removedPassage", { number }), t("readingEditor.undo"))
      }
      onMove={(id, direction) => moveItem(onChange, id, direction)}
      noMatchTitle={t("readingEditor.listNoMatchesTitle")}
      noMatchBody={t("readingEditor.listNoMatchesBody")}
    />
  );
}
