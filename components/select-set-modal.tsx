"use client";

import { useState } from "react";
import { useSubjects } from "@/lib/subject-context";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { ChevronRight, FolderOpen, MoreHorizontal, Plus, Share2, TextCursorInput, Trash2 } from "lucide-react";
import { ShareDialog } from "@/components/share/share-dialog";
import { DeleteSetDialog, NewFileDialog, RenameSetDialog, setType } from "@/components/sets/set-dialogs";
import { useT } from "@/lib/i18n/client";
import { getSetCount } from "@/lib/set-meta";
import { cn } from "@/lib/utils";
import { useSetActions } from "@/components/sets/use-set-actions";

interface SelectSetModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: "mcq" | "reading" | "Audio Flashcard";
  /** Called when a set is selected or created (it is active by then). */
  onSelect: (isEmpty?: boolean, setId?: string) => void;
  darkMode: boolean;
}

type Target = { id: string; name: string; count: number };

/** Pick the file to practise or edit, or create one. Rename, share and delete each ask in their own dialog. */
export function SelectSetModal({ open, onOpenChange, category, onSelect }: SelectSetModalProps) {
  const t = useT();
  const { activeSubjectId } = useSubjects();
  const actions = useSetActions(category);
  const sets = actions.sets;
  const type = setType(category);

  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<Target | null>(null);
  const [deleting, setDeleting] = useState<Target | null>(null);
  const [sharing, setSharing] = useState<{ id: string; name: string } | null>(null);

  if (!activeSubjectId) return null;

  const title = category === "mcq" ? t("sets.chooseMcq") : category === "reading" ? t("sets.chooseReading") : t("sets.chooseListening");
  const listLabel = category === "mcq" ? t("sets.listMcq") : category === "reading" ? t("sets.listReading") : t("sets.listListening");

  const handleSelect = (setId: string) => {
    actions.setActive(setId);
    const set = sets.find((s) => s.id === setId);
    onOpenChange(false);
    onSelect(set ? getSetCount(set) === 0 : false, setId);
  };

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        description={t("sets.description")}
        icon={type.icon}
        tone={type.tone}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.close")}
            </Button>
            <Button type="button" className={type.button} onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              {t("sets.newFile")}
            </Button>
          </>
        }
      >
        {sets.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            <FolderOpen className="mb-2 size-6" aria-hidden="true" />
            {t("sets.empty")}
          </div>
        ) : (
          <ul
            className="-mx-1 max-h-[min(20rem,50dvh)] divide-y overflow-y-auto overscroll-contain rounded-xl border"
            aria-label={listLabel}
          >
            {sets.map((set) => {
              const count = getSetCount(set);
              const target = { id: set.id, name: set.name, count };
              return (
                <li key={set.id} className="flex items-center gap-1 pr-1.5 transition-colors hover:bg-accent/60">
                  <button
                    type="button"
                    onClick={() => handleSelect(set.id)}
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pl-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
                  >
                    <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", type.chip)}>
                      <type.icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{set.name}</span>
                      <span className="block text-xs text-muted-foreground">{t(type.count, { count })}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("library.moreFor", { name: set.name })}
                        className="size-11 shrink-0 rounded-lg text-muted-foreground hover:text-foreground lg:size-9"
                      >
                        <MoreHorizontal className="size-5" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    {/* Above the dialog it's in. */}
                    <DropdownMenuContent align="end" className="z-[120] min-w-48">
                      <DropdownMenuItem onSelect={() => setSharing({ id: set.id, name: set.name })} className="min-h-11 lg:min-h-9">
                        <Share2 aria-hidden="true" />
                        {t("share.dialogTitle")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setRenaming(target)} className="min-h-11 lg:min-h-9">
                        <TextCursorInput aria-hidden="true" />
                        {t("common.rename")}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(target)} className="min-h-11 lg:min-h-9">
                        <Trash2 aria-hidden="true" />
                        {t("common.delete")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        )}
      </ResponsiveDialog>

      <NewFileDialog
        open={creating}
        onOpenChange={setCreating}
        category={category}
        lockCategory
        onCreated={(_category, setId) => {
          onOpenChange(false);
          onSelect(true, setId); // new sets are always empty
        }}
      />
      <RenameSetDialog category={category} set={renaming} onOpenChange={(isOpen) => !isOpen && setRenaming(null)} />
      <DeleteSetDialog category={category} set={deleting} onOpenChange={(isOpen) => !isOpen && setDeleting(null)} />
      <ShareDialog
        setId={sharing?.id ?? null}
        setName={sharing?.name ?? ""}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSharing(null);
        }}
      />
    </>
  );
}
