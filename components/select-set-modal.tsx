"use client";

import { useState } from "react";
import { useSubjects } from "@/lib/subject-context";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, FileText, LayoutList, Pencil, Trash2, Check, X, Share2 } from "lucide-react";
import { ShareDialog } from "@/components/share/share-dialog";
import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";
import { getSetCount } from "@/lib/set-meta";
import { useSetActions } from "@/components/sets/use-set-actions";

interface SelectSetModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: "mcq" | "reading" | "Audio Flashcard";
  onSelect: (isEmpty?: boolean) => void; // Called when a set is selected or created
  darkMode: boolean;
}

export function SelectSetModal({
  open,
  onOpenChange,
  category,
  onSelect,
  darkMode,
}: SelectSetModalProps) {
  const t = useT();
  const { activeSubjectId } = useSubjects();
  const actions = useSetActions(category);
  const sets = actions.sets;

  const [showNewInput, setShowNewInput] = useState(false);
  const [newSetName, setNewSetName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [sharing, setSharing] = useState<{ id: string; name: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const pending = actions.pending;

  if (!activeSubjectId) return null;

  const title = category === "mcq" ? t("sets.chooseMcq") : category === "reading" ? t("sets.chooseReading") : t("sets.chooseListening");
  const listLabel = category === "mcq" ? t("sets.listMcq") : category === "reading" ? t("sets.listReading") : t("sets.listListening");
  const itemCount = (set: (typeof sets)[number]) => {
    const n = getSetCount(set);
    if (category === "mcq") return t("sets.questionCount", { count: n });
    if (category === "reading") return t("sets.passageCount", { count: n });
    return t("sets.wordCount", { count: n });
  };

  const handleSelect = (setId: string) => {
    actions.setActive(setId);
    const set = sets.find((s) => s.id === setId);
    onOpenChange(false);
    onSelect(set ? getSetCount(set) === 0 : false);
  };

  const handleEditSave = async (setId: string) => {
    // Keep the field open when it failed, so the user can try again.
    if (await actions.rename(setId, editName)) setEditingId(null);
  };

  const handleDelete = async (setId: string) => {
    if (await actions.remove(setId)) setDeletingId(null);
  };

  const handleCreateNew = async () => {
    const newId = await actions.create(newSetName);
    if (!newId) return;
    setNewSetName("");
    setShowNewInput(false);
    onOpenChange(false);
    onSelect(true); // new sets are always empty
  };

  const handleModalClose = (open: boolean) => {
    if (!open) {
      if (pending) return; // don't close in the middle of a save
      setShowNewInput(false);
      setNewSetName("");
      setEditingId(null);
      setDeletingId(null);
    }
    onOpenChange(open);
  };

  const iconButton =
    "size-11 shrink-0 rounded-lg md:size-9";

  return (
    <Dialog open={open} onOpenChange={handleModalClose}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto supports-[height:100dvh]:max-h-[90dvh]">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{t("sets.description")}</DialogDescription>

        <ul className="my-2 max-h-72 space-y-2 overflow-y-auto pr-1" aria-label={listLabel}>
          {sets.length === 0 ? (
            <li className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
              {t("sets.empty")}
            </li>
          ) : (
            sets.map((set) => {
              const isEditing = editingId === set.id;
              const isDeleting = deletingId === set.id;
              const Icon = category === "mcq" ? LayoutList : FileText;
              return (
                <li key={set.id} className="rounded-xl border bg-card">
                  {isEditing ? (
                    <form
                      className="flex items-center gap-2 p-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleEditSave(set.id);
                      }}
                    >
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        aria-label={t("sets.fileName")}
                        maxLength={200}
                        className="h-11 md:h-9"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.stopPropagation();
                            setEditingId(null);
                          }
                        }}
                      />
                      <Button
                        type="submit"
                        size="icon"
                        variant="ghost"
                        className={`${iconButton} text-emerald-600 dark:text-emerald-400`}
                        aria-label={t("sets.saveName")}
                        pending={pending?.type === "rename" && pending.id === set.id}
                        pendingText=""
                      >
                        <Check className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className={iconButton}
                        aria-label={t("sets.cancelRename")}
                        onClick={() => setEditingId(null)}
                      >
                        <X className="size-4" aria-hidden="true" />
                      </Button>
                    </form>
                  ) : isDeleting ? (
                    <div className="flex flex-wrap items-center gap-2 p-3" role="group" aria-label={t("sets.deleteLabel", { name: set.name })}>
                      <p className="min-w-0 flex-1 text-sm">
                        {rich(t("sets.deleteConfirm"), {
                          name: <span className="font-semibold [overflow-wrap:anywhere]">&quot;{set.name}&quot;</span>,
                        })}
                      </p>
                      <div className="flex gap-2">
                        <Button
                          variant="destructive"
                          className="h-11 md:h-9"
                          onClick={() => handleDelete(set.id)}
                          pending={pending?.type === "delete" && pending.id === set.id}
                          pendingText={t("common.deleting")}
                        >
                          {t("common.delete")}
                        </Button>
                        <Button
                          variant="outline"
                          className="h-11 md:h-9"
                          onClick={() => setDeletingId(null)}
                          disabled={pending?.type === "delete" && pending.id === set.id}
                        >
                          {t("common.cancel")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 pr-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelect(set.id)}
                        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-l-xl px-3 py-2 text-left transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{set.name}</span>
                          <span className="block text-xs text-muted-foreground">{itemCount(set)}</span>
                        </span>
                      </button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className={`${iconButton} text-muted-foreground hover:text-foreground`}
                        aria-label={t("sets.shareLabel", { name: set.name })}
                        title={t("share.dialogTitle")}
                        onClick={() => {
                          setEditingId(null);
                          setDeletingId(null);
                          setSharing({ id: set.id, name: set.name });
                        }}
                      >
                        <Share2 className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className={`${iconButton} text-muted-foreground hover:text-foreground`}
                        aria-label={t("sets.renameLabel", { name: set.name })}
                        onClick={() => {
                          setDeletingId(null);
                          setEditName(set.name);
                          setEditingId(set.id);
                        }}
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className={`${iconButton} text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400`}
                        aria-label={t("sets.deleteLabel", { name: set.name })}
                        onClick={() => {
                          setEditingId(null);
                          setDeletingId(set.id);
                        }}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </li>
              );
            })
          )}
        </ul>

        <div className="border-t pt-4">
          {!showNewInput ? (
            <Button onClick={() => setShowNewInput(true)} variant="outline" className="h-11 w-full border-dashed">
              <Plus aria-hidden="true" />
              {t("sets.newFile")}
            </Button>
          ) : (
            <form
              className="space-y-3 rounded-xl border bg-muted/40 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                handleCreateNew();
              }}
            >
              <label htmlFor="new-set-name" className="block text-sm font-medium">
                {t("sets.fileName")}
              </label>
              <Input
                id="new-set-name"
                placeholder={t("sets.namePlaceholder", { number: sets.length + 1 })}
                value={newSetName}
                maxLength={200}
                onChange={(e) => setNewSetName(e.target.value)}
                className="h-11 md:h-9"
                autoFocus
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  onClick={() => setShowNewInput(false)}
                  variant="ghost"
                  className="h-11 flex-1 md:h-9"
                  disabled={pending?.type === "create"}
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  type="submit"
                  className="h-11 flex-1 md:h-9"
                  pending={pending?.type === "create"}
                  pendingText={t("sets.creating")}
                >
                  {t("sets.create")}
                </Button>
              </div>
            </form>
          )}
        </div>

        <div className="flex justify-end">
          <DialogClose asChild>
            <Button variant="outline" className="h-11 md:h-9" disabled={!!pending}>
            {t("common.close")}
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
      <ShareDialog
        setId={sharing?.id ?? null}
        setName={sharing?.name ?? ""}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSharing(null);
        }}
      />
    </Dialog>
  );
}
