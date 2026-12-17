"use client";

import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, ChevronLeft, ChevronRight, Plus, SearchX, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import { ACCENT, useModKey, type EditorAccent } from "./editor-shell";

type WithId = { id: string };
type SetItems<T> = React.Dispatch<React.SetStateAction<T[]>>;
export type MobileView = "list" | "detail";

/**
 * Which item is open in the editor. Falls back to the first item when nothing (or a
 * removed item) is selected, so the detail pane is never empty on desktop.
 */
export function useEditorSelection<T extends WithId>(items: T[]) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<MobileView>("list");
  // The item whose first field should take focus when it opens (a newly added one).
  const [focusId, setFocusId] = useState<string | null>(null);
  const effectiveId = items.some((i) => i.id === selectedId) ? selectedId : (items[0]?.id ?? null);

  const select = (id: string, options: { open?: boolean; focus?: boolean } = {}) => {
    setSelectedId(id);
    if (options.open !== false) setMobileView("detail");
    setFocusId(options.focus ? id : null);
  };

  return { selectedId: effectiveId, select, mobileView, setMobileView, focusId };
}

/** Removes one item and offers Undo in a toast (puts it back at the same position). */
export function removeWithUndo<T extends WithId>(
  setItems: SetItems<T>,
  items: T[],
  id: string,
  message: string,
  undoLabel: string
) {
  const index = items.findIndex((i) => i.id === id);
  if (index < 0) return;
  const removed = items[index];
  setItems((prev) => prev.filter((i) => i.id !== id));
  toast.success(message, {
    action: {
      label: undoLabel,
      onClick: () =>
        setItems((prev) =>
          prev.some((i) => i.id === id) ? prev : [...prev.slice(0, index), removed, ...prev.slice(index)]
        ),
    },
  });
}

/** Moves one item up (-1) or down (+1) in the list. */
export function moveItem<T extends WithId>(setItems: SetItems<T>, id: string, direction: -1 | 1) {
  setItems((prev) => {
    const i = prev.findIndex((item) => item.id === id);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= prev.length) return prev;
    const next = [...prev];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
}

interface EditorSplitProps<T extends WithId> {
  accent: EditorAccent;
  /** Every item, in saved order. */
  items: T[];
  /** The items the search lets through. */
  displayed: T[];
  selectedId: string | null;
  onSelect: (id: string, options?: { open?: boolean }) => void;
  mobileView: MobileView;
  onMobileViewChange: (view: MobileView) => void;
  /** Search field shown above the list. */
  search?: React.ReactNode;
  /** Accessible name of the list, e.g. "Questions". */
  listLabel: string;
  /** "Question 3" — used in titles and button labels. */
  itemName: (number: number) => string;
  /** The row body (title and small details). */
  renderRow: (item: T, number: number) => React.ReactNode;
  /** The editor for the selected item. */
  renderDetail: (item: T, number: number) => React.ReactNode;
  addLabel: string;
  onAdd: () => void;
  onRemove: (id: string, number: number) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  noMatchTitle: string;
  noMatchBody: string;
}

/**
 * Two panes on desktop (list on the left, the selected item's editor on the right),
 * list → detail on phones with a sticky bottom bar.
 */
export function EditorSplit<T extends WithId>({
  accent,
  items,
  displayed,
  selectedId,
  onSelect,
  mobileView,
  onMobileViewChange,
  search,
  listLabel,
  itemName,
  renderRow,
  renderDetail,
  addLabel,
  onAdd,
  onRemove,
  onMove,
  noMatchTitle,
  noMatchBody,
}: EditorSplitProps<T>) {
  const t = useT();
  const mod = useModKey();
  const a = ACCENT[accent];
  const rootRef = useRef<HTMLDivElement>(null);

  // Position in the whole file, so numbers stay the same while searching.
  const numberById = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item, i) => map.set(item.id, i + 1));
    return map;
  }, [items]);

  const selected = items.find((i) => i.id === selectedId) ?? null;
  const selectedNumber = selected ? (numberById.get(selected.id) ?? 0) : 0;
  const selectedIndex = selected ? items.indexOf(selected) : -1;
  const displayIndex = selected ? displayed.findIndex((i) => i.id === selected.id) : -1;
  const prevItem = displayIndex > 0 ? displayed[displayIndex - 1] : null;
  const nextItem =
    displayIndex >= 0 ? (displayed[displayIndex + 1] ?? null) : (displayed[0] ?? null);

  // Keep the selected row in view (after adding, moving, or prev/next).
  useEffect(() => {
    if (!selectedId) return;
    const row = rootRef.current?.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(selectedId)}"]`);
    row?.scrollIntoView({ block: "nearest" });
  }, [selectedId, selectedIndex]);

  // Phones: start the detail (or the list) at the top when switching between them.
  useEffect(() => {
    rootRef.current?.closest("main")?.scrollTo({ top: 0 });
  }, [mobileView, selectedId]);

  const go = (item: T | null) => item && onSelect(item.id, { open: true });

  const remove = (id: string) => {
    const number = numberById.get(id) ?? 0;
    const idx = displayed.findIndex((i) => i.id === id);
    const neighbour = displayed[idx + 1] ?? displayed[idx - 1] ?? null;
    onRemove(id, number);
    if (neighbour) onSelect(neighbour.id, { open: mobileView === "detail" });
    else onMobileViewChange("list");
  };

  const addButton = (className?: string) => (
    <Button
      onClick={onAdd}
      title={t("editorUi.addShortcut", { label: addLabel, keys: `${mod}+Enter` })}
      className={cn("h-11 md:h-9", a.button, className)}
    >
      <Plus aria-hidden="true" />
      {addLabel}
    </Button>
  );

  return (
    <div
      ref={rootRef}
      className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col lg:grid lg:h-full lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] lg:overflow-hidden"
    >
      {/* List */}
      <section
        aria-label={listLabel}
        className={cn(
          "flex flex-1 flex-col lg:h-full lg:min-h-0 lg:border-r",
          mobileView === "detail" && "hidden lg:flex"
        )}
      >
        <div className="sticky top-0 z-10 shrink-0 space-y-2 border-b bg-background p-3 lg:static">
          {search}
          {addButton("hidden w-full lg:inline-flex")}
        </div>
        {displayed.length === 0 ? (
          <div className="m-3 flex flex-col items-center rounded-xl border border-dashed px-6 py-10 text-center">
            <SearchX className="mb-3 size-8 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">{noMatchTitle}</p>
            <p className="mt-1 text-sm text-muted-foreground">{noMatchBody}</p>
          </div>
        ) : (
          <ol className="flex-1 space-y-1.5 p-3 lg:overflow-y-auto">
            {displayed.map((item) => {
              const number = numberById.get(item.id) ?? 0;
              const isSelected = item.id === selectedId;
              return (
                <li
                  key={item.id}
                  data-row-id={item.id}
                  className={cn(
                    "group flex items-stretch rounded-xl border bg-card transition-colors",
                    isSelected ? a.selected : "hover:border-foreground/20"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(item.id, { open: true })}
                    aria-current={isSelected ? "true" : undefined}
                    className="flex min-h-14 min-w-0 flex-1 items-start gap-3 rounded-l-xl p-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular-nums",
                        a.chip
                      )}
                    >
                      {number}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="sr-only">{itemName(number)}: </span>
                      {renderRow(item, number)}
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => remove(item.id)}
                    aria-label={t("editorUi.removeItem", { item: itemName(number) })}
                    title={t("editorUi.remove")}
                    className="m-1 size-11 shrink-0 self-center text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ol>
        )}
        {/* Phones: add without scrolling back up. */}
        <div className="sticky bottom-0 z-10 mt-auto border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
          {addButton("w-full")}
        </div>
      </section>

      {/* Detail */}
      <section
        aria-label={selected ? itemName(selectedNumber) : undefined}
        className={cn(
          "flex flex-1 flex-col lg:h-full lg:min-h-0 lg:overflow-y-auto",
          mobileView === "list" && "hidden lg:flex"
        )}
      >
        {selected ? (
          <>
            <div className="sticky top-0 z-10 flex shrink-0 items-center gap-1 border-b bg-background/95 px-2 py-2 backdrop-blur sm:px-4">
              <Button
                variant="ghost"
                onClick={() => onMobileViewChange("list")}
                className="h-11 shrink-0 gap-1 px-2 lg:hidden"
              >
                <ArrowLeft aria-hidden="true" />
                {t("editorUi.backToList")}
              </Button>
              <h2 className="min-w-0 flex-1 truncate px-1 text-sm font-semibold lg:text-base">
                <span>{itemName(selectedNumber)}</span>
                <span className="ml-2 hidden text-sm font-normal text-muted-foreground lg:inline">
                  {t("editorUi.position", { current: selectedNumber, total: items.length })}
                </span>
              </h2>
              <div className="hidden items-center gap-1 lg:flex">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => go(prevItem)}
                  disabled={!prevItem}
                  aria-label={t("editorUi.previous")}
                  title={t("editorUi.previous")}
                  className="size-9"
                >
                  <ChevronLeft aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => go(nextItem)}
                  disabled={!nextItem}
                  aria-label={t("editorUi.next")}
                  title={t("editorUi.next")}
                  className="size-9"
                >
                  <ChevronRight aria-hidden="true" />
                </Button>
                <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onMove(selected.id, -1)}
                disabled={selectedIndex <= 0}
                aria-label={t("editorUi.moveUp")}
                title={t("editorUi.moveUp")}
                className="size-11 md:size-9"
              >
                <ArrowUp aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onMove(selected.id, 1)}
                disabled={selectedIndex < 0 || selectedIndex >= items.length - 1}
                aria-label={t("editorUi.moveDown")}
                title={t("editorUi.moveDown")}
                className="size-11 md:size-9"
              >
                <ArrowDown aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => remove(selected.id)}
                aria-label={t("editorUi.removeItem", { item: itemName(selectedNumber) })}
                title={t("editorUi.remove")}
                className="size-11 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </div>

            <div className="flex-1 px-3 py-4 sm:px-6 sm:py-6">
              <div className="mx-auto w-full max-w-3xl">{renderDetail(selected, selectedNumber)}</div>
            </div>

            {/* Phones: previous / next and add, always in reach. */}
            <nav
              aria-label={t("editorUi.itemNavigation")}
              className="sticky bottom-0 z-10 flex items-center gap-2 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
            >
              <Button
                variant="outline"
                size="icon"
                onClick={() => go(prevItem)}
                disabled={!prevItem}
                aria-label={t("editorUi.previous")}
                className="size-11"
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <span className="min-w-16 text-center text-sm font-medium text-muted-foreground tabular-nums">
                {t("editorUi.position", { current: selectedNumber, total: items.length })}
              </span>
              <Button
                variant="outline"
                size="icon"
                onClick={() => go(nextItem)}
                disabled={!nextItem}
                aria-label={t("editorUi.next")}
                className="size-11"
              >
                <ChevronRight aria-hidden="true" />
              </Button>
              {addButton("ml-auto flex-1")}
            </nav>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-muted-foreground">
            {t("editorUi.noSelection")}
          </div>
        )}
      </section>
    </div>
  );
}
