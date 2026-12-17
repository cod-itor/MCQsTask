"use client";

import { useState, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { ReadingPassageEditor } from "./reading-passage-editor";
import { ListChecks, Pencil, SearchX, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReadingPassage } from "@/lib/types";
import { useT } from "@/lib/i18n/client";

interface ReadingStructuredEditorProps {
  passages: ReadingPassage[];
  onChange: (passages: ReadingPassage[]) => void;
  displayedPassages?: ReadingPassage[];
  darkMode: boolean;
}

export function ReadingStructuredEditor({
  passages,
  onChange,
  displayedPassages,
  darkMode,
}: ReadingStructuredEditorProps) {
  const t = useT();
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  // Position of each passage in the whole file, so numbers stay the same while searching.
  const numberById = useMemo(() => {
    const map = new Map<string, number>();
    passages.forEach((p, i) => map.set(p.id, i + 1));
    return map;
  }, [passages]);

  const handleEditorSave = useCallback(
    (updatedPassage: ReadingPassage) => {
      if (editingIndex === null) return;

      const updated = [...passages];
      const actualIndex = passages.findIndex(p => p.id === updatedPassage.id);
      if (actualIndex >= 0) {
        updated[actualIndex] = updatedPassage;
        onChange(updated);
      }
      setEditingIndex(null);
    },
    [editingIndex, passages, onChange]
  );

  const removePassage = useCallback(
    (index: number) => {
      const passageToRemove = (displayedPassages || passages)[index];
      const updated = passages.filter((p) => p.id !== passageToRemove.id);
      onChange(updated);
      if (expandedIndex === index) {
        setExpandedIndex(null);
      }
    },
    [passages, onChange, expandedIndex]
  );

  const handleNext = useCallback(() => {
    const renderList = displayedPassages || passages;
    if (editingIndex !== null && editingIndex < renderList.length - 1) {
      const newIndex = editingIndex + 1;
      setEditingIndex(newIndex);
      setExpandedIndex(newIndex);
    }
  }, [editingIndex, displayedPassages, passages]);

  const handlePrevious = useCallback(() => {
    if (editingIndex !== null && editingIndex > 0) {
      const newIndex = editingIndex - 1;
      setEditingIndex(newIndex);
      setExpandedIndex(newIndex);
    }
  }, [editingIndex]);

  const handleJumpTo = useCallback(
    (passageNumber: number) => {
      const renderList = displayedPassages || passages;
      const newIndex = passageNumber - 1;
      if (newIndex >= 0 && newIndex < renderList.length) {
        setEditingIndex(null);
        setExpandedIndex(null);
        setTimeout(() => {
          setEditingIndex(newIndex);
          setExpandedIndex(newIndex);
        }, 0);
      }
    },
    [displayedPassages, passages]
  );

  const renderList = displayedPassages || passages;

  if (editingIndex !== null && expandedIndex === editingIndex) {
    const passageToEdit = renderList[editingIndex];

    return (
      <div className="space-y-4">
        <ReadingPassageEditor
          key={`${passageToEdit.id}-${editingIndex}`}
          mode="edit"
          initialData={passageToEdit}
          onSave={handleEditorSave}
          onCancel={() => setEditingIndex(null)}
          darkMode={darkMode}
          passageNumber={editingIndex + 1}
          totalPassages={renderList.length}
          onNext={handleNext}
          onPrevious={handlePrevious}
          onJumpTo={handleJumpTo}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {renderList.length > 0 && (
        <ol className="space-y-3">
          {renderList.map((passage, displayIndex) => {
            const number = numberById.get(passage.id) ?? displayIndex + 1;
            const selected = expandedIndex === displayIndex;
            const questionCount = passage.questions.length;
            const globalCount = passage.globalOptions?.length ?? 0;
            return (
              <li
                key={`passage-${passage.id || displayIndex}`}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-3 shadow-xs transition-colors duration-150 sm:p-4",
                  selected
                    ? "border-emerald-600/60 ring-1 ring-emerald-600/30"
                    : "hover:border-foreground/20"
                )}
                onClick={() =>
                  setExpandedIndex(
                    expandedIndex === displayIndex ? null : displayIndex
                  )
                }
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-xs font-semibold text-emerald-800 tabular-nums dark:text-emerald-300"
                >
                  {number}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 font-medium break-words text-foreground">
                    <span className="sr-only">{t("readingEditor.passageNumberPrefix", { number })} </span>
                    {passage.header || t("readingEditor.untitledPassage")}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-muted-foreground">
                      <ListChecks className="size-3" aria-hidden="true" />
                      {t("readingEditor.questionCount", { count: questionCount })}
                    </span>
                    {globalCount > 0 && (
                      <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-800 dark:text-emerald-300">
                        {t("readingEditor.globalOptionCount", { count: globalCount })}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedIndex(displayIndex);
                      setEditingIndex(displayIndex);
                    }}
                    aria-label={t("readingEditor.editPassageNumber", { number })}
                    className="size-11 px-0 text-emerald-800 hover:bg-emerald-500/10 hover:text-emerald-900 sm:w-auto sm:px-3 md:h-9 dark:text-emerald-300 dark:hover:text-emerald-200"
                  >
                    <Pencil aria-hidden="true" />
                    <span className="hidden sm:inline">{t("common.edit")}</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      removePassage(displayIndex);
                    }}
                    aria-label={t("readingEditor.removePassageNumber", { number })}
                    title={t("readingEditor.removePassage")}
                    className="size-11 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {renderList.length === 0 && (
        <div className="flex flex-col items-center rounded-xl border border-dashed bg-card px-6 py-10 text-center">
          <SearchX className="mb-3 size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">
            {passages.length > 0 ? t("readingEditor.listNoMatchesTitle") : t("readingEditor.listEmptyTitle")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {passages.length > 0
              ? t("readingEditor.listNoMatchesBody")
              : t("readingEditor.listEmptyBody")}
          </p>
        </div>
      )}
    </div>
  );
}
