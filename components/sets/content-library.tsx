"use client";

import type React from "react";
import { useId, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  FilePlus2,
  Headphones,
  ListChecks,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Share2,
  TextCursorInput,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ShareDialog } from "@/components/share/share-dialog";
import { useSubjects } from "@/lib/subject-context";
import { getSetCount, getSetEditedAt } from "@/lib/set-meta";
import { LOCALE_INTL } from "@/lib/i18n/config";
import { useLocale, useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";
import type { MessageKey } from "@/lib/i18n/translate";
import { cn } from "@/lib/utils";
import { useSetActions, type AnyCategorySet, type SetCategory } from "./use-set-actions";

export type LibraryAction = "edit" | "practice" | "exam";

const TYPES: {
  category: SetCategory;
  tab: MessageKey;
  empty: MessageKey;
  count: MessageKey;
  icon: React.ElementType;
  chip: string;
  button: string;
}[] = [
  {
    category: "mcq",
    tab: "library.tabMcq",
    empty: "library.emptyMcq",
    count: "sets.questionCount",
    icon: ListChecks,
    chip: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
    button: "bg-blue-600 text-white hover:bg-blue-700",
  },
  {
    category: "reading",
    tab: "library.tabReading",
    empty: "library.emptyReading",
    count: "sets.passageCount",
    icon: BookOpen,
    chip: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
    button: "bg-emerald-700 text-white hover:bg-emerald-800",
  },
  {
    category: "Audio Flashcard",
    tab: "library.tabListening",
    empty: "library.emptyListening",
    count: "sets.wordCount",
    icon: Headphones,
    chip: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
    button: "bg-violet-600 text-white hover:bg-violet-700",
  },
];

interface ContentLibraryProps {
  /** Opens a file (already made active) in its editor or a practice mode. */
  onOpen: (category: SetCategory, action: LibraryAction) => void;
  /** Starts loading a type's pages (editor and practice) before a row is clicked. */
  onPrefetch?: (category: SetCategory) => void;
}

/**
 * The subject's files by type, each with its size and last change, and the common
 * actions (practice, edit, share, rename, delete) right on the row.
 */
export function ContentLibrary({ onOpen, onPrefetch }: ContentLibraryProps) {
  const t = useT();
  const { activeSubjectId, mcqSets, readingSets, listeningSets } = useSubjects();
  const [tab, setTab] = useState<SetCategory>("mcq");
  const headingId = useId();

  const fileCount = (category: SetCategory) => {
    const id = activeSubjectId ?? "";
    return (category === "mcq" ? mcqSets[id] : category === "reading" ? readingSets[id] : listeningSets[id])?.length ?? 0;
  };

  return (
    <section aria-labelledby={headingId} className="mt-10">
      <div className="mb-4">
        <h2 id={headingId} className="text-lg font-semibold">
          {t("library.heading")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("library.description")}</p>
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab(v as SetCategory)}>
        <TabsList aria-label={t("library.tabsLabel")} className="grid h-11 w-full grid-cols-3 sm:w-auto sm:min-w-96 md:h-10">
          {TYPES.map((type) => (
            <TabsTrigger key={type.category} value={type.category} className="gap-1.5">
              <type.icon aria-hidden="true" />
              {t(type.tab)}
              <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">
                {fileCount(type.category)}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
        {TYPES.map((type) => (
          <TabsContent key={type.category} value={type.category} className="mt-4">
            <SetList type={type} onOpen={onOpen} onPrefetch={onPrefetch} />
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}

function SetList({
  type,
  onOpen,
  onPrefetch,
}: {
  type: (typeof TYPES)[number];
  onOpen: ContentLibraryProps["onOpen"];
  onPrefetch?: ContentLibraryProps["onPrefetch"];
}) {
  const t = useT();
  const locale = useLocale();
  const actions = useSetActions(type.category);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sharing, setSharing] = useState<{ id: string; name: string } | null>(null);
  const nameId = useId();
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(LOCALE_INTL[locale], { dateStyle: "medium" }), [locale]);

  // Newest change first, so the file you worked on last is on top.
  const sets = [...actions.sets].sort((a, b) => getSetEditedAt(b) - getSetEditedAt(a));

  const open = (set: AnyCategorySet, action: LibraryAction) => {
    actions.setActive(set.id);
    // Empty files always open in the editor.
    onOpen(type.category, getSetCount(set) === 0 ? "edit" : action);
  };

  const submitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = await actions.create(newName);
    if (id) {
      setCreating(false);
      setNewName("");
      onOpen(type.category, "edit");
    }
  };

  const iconBtn = "size-11 shrink-0 text-muted-foreground hover:text-foreground md:size-9";

  return (
    <div className="space-y-2">
      {creating ? (
        <form onSubmit={submitCreate} className="flex flex-col gap-2 rounded-xl border bg-muted/40 p-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 space-y-1.5">
            <label htmlFor={nameId} className="block text-sm font-medium">
              {t("sets.fileName")}
            </label>
            <Input
              id={nameId}
              value={newName}
              maxLength={200}
              placeholder={t("sets.namePlaceholder", { number: actions.sets.length + 1 })}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setCreating(false);
              }}
              className="h-11 bg-background md:h-9"
              autoFocus
            />
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCreating(false)}
              disabled={actions.isPending("create")}
              className="h-11 flex-1 md:h-9"
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              pending={actions.isPending("create")}
              pendingText={t("sets.creating")}
              className={cn("h-11 flex-1 md:h-9", type.button)}
            >
              {t("sets.create")}
            </Button>
          </div>
        </form>
      ) : (
        <Button
          variant="outline"
          onClick={() => setCreating(true)}
          className="h-11 w-full border-dashed sm:w-auto md:h-9"
        >
          <Plus aria-hidden="true" />
          {t("library.newSet")}
        </Button>
      )}

      {sets.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-10 text-center">
          <FilePlus2 className="mb-3 size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">{t(type.empty)}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("library.emptyBody")}</p>
        </div>
      ) : (
        <ul
          className="space-y-2"
          aria-label={t("library.listLabel", { type: t(type.tab) })}
          onPointerEnter={() => onPrefetch?.(type.category)}
          onTouchStart={() => onPrefetch?.(type.category)}
          onFocus={() => onPrefetch?.(type.category)}
        >
          {sets.map((set) => {
            const count = getSetCount(set);
            const isEmpty = count === 0;
            const busyDelete = actions.isPending("delete", set.id);

            if (renamingId === set.id) {
              return (
                <li key={set.id} className="rounded-xl border bg-card">
                  <form
                    className="flex items-center gap-2 p-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (await actions.rename(set.id, renameText)) setRenamingId(null);
                    }}
                  >
                    <Input
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      aria-label={t("sets.fileName")}
                      maxLength={200}
                      className="h-11 md:h-9"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setRenamingId(null);
                      }}
                    />
                    <Button
                      type="submit"
                      size="icon"
                      variant="ghost"
                      className="size-11 shrink-0 text-emerald-600 md:size-9 dark:text-emerald-400"
                      aria-label={t("sets.saveName")}
                      pending={actions.isPending("rename", set.id)}
                      pendingText=""
                    >
                      <Check className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-11 shrink-0 md:size-9"
                      aria-label={t("sets.cancelRename")}
                      onClick={() => setRenamingId(null)}
                    >
                      <X className="size-4" aria-hidden="true" />
                    </Button>
                  </form>
                </li>
              );
            }

            if (deletingId === set.id) {
              return (
                <li key={set.id} className="rounded-xl border border-destructive/40 bg-destructive/5">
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
                        onClick={async () => {
                          if (await actions.remove(set.id)) setDeletingId(null);
                        }}
                        pending={busyDelete}
                        pendingText={t("common.deleting")}
                      >
                        {t("common.delete")}
                      </Button>
                      <Button variant="outline" className="h-11 md:h-9" onClick={() => setDeletingId(null)} disabled={busyDelete}>
                        {t("common.cancel")}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            }

            const startRename = () => {
              setDeletingId(null);
              setRenameText(set.name);
              setRenamingId(set.id);
            };
            const startDelete = () => {
              setRenamingId(null);
              setDeletingId(set.id);
            };
            const share = () => setSharing({ id: set.id, name: set.name });

            return (
              <li
                key={set.id}
                className="flex flex-col gap-1 rounded-xl border bg-card transition-colors hover:border-foreground/20 sm:flex-row sm:items-center sm:pr-2"
              >
                <button
                  type="button"
                  onClick={() => open(set, "edit")}
                  aria-label={t("library.openToEdit", { name: set.name })}
                  className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", type.chip)}>
                    <type.icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{set.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t(type.count, { count })}
                      <span aria-hidden="true"> · </span>
                      <span className="sr-only">, </span>
                      {t("library.edited", { date: dateFormat.format(getSetEditedAt(set)) })}
                    </span>
                  </span>
                </button>

                <div className="flex items-center gap-1 border-t px-2 py-1.5 sm:border-0 sm:p-0">
                  {isEmpty ? (
                    <Button onClick={() => open(set, "edit")} className={cn("h-11 flex-1 sm:flex-none md:h-9", type.button)}>
                      <Plus aria-hidden="true" />
                      {t("library.addContent")}
                    </Button>
                  ) : (
                    <>
                      <Button onClick={() => open(set, "practice")} className={cn("h-11 flex-1 sm:flex-none md:h-9", type.button)}>
                        <Play aria-hidden="true" />
                        {t("library.practice")}
                      </Button>
                      {type.category === "mcq" && (
                        <Button variant="outline" onClick={() => open(set, "exam")} className="hidden h-9 sm:inline-flex">
                          <Timer aria-hidden="true" />
                          {t("library.exam")}
                        </Button>
                      )}
                    </>
                  )}
                  <Button
                    variant="ghost"
                    onClick={() => open(set, "edit")}
                    className={cn("h-11 px-3 md:h-9", isEmpty && "hidden")}
                  >
                    <Pencil aria-hidden="true" />
                    {t("common.edit")}
                  </Button>
                  {/* Desktop: every action visible. */}
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={share}
                    aria-label={t("sets.shareLabel", { name: set.name })}
                    title={t("share.dialogTitle")}
                    className={cn(iconBtn, "hidden sm:inline-flex")}
                  >
                    <Share2 className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={startRename}
                    aria-label={t("sets.renameLabel", { name: set.name })}
                    title={t("common.rename")}
                    className={cn(iconBtn, "hidden sm:inline-flex")}
                  >
                    <TextCursorInput className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={startDelete}
                    aria-label={t("sets.deleteLabel", { name: set.name })}
                    title={t("common.delete")}
                    className={cn(iconBtn, "hidden hover:bg-destructive/10 hover:text-destructive sm:inline-flex")}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                  {/* Phones: the rest in a menu. */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("library.moreFor", { name: set.name })}
                        className={cn(iconBtn, "sm:hidden")}
                      >
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-48">
                      {type.category === "mcq" && !isEmpty && (
                        <DropdownMenuItem onSelect={() => open(set, "exam")} className="min-h-11">
                          <Timer aria-hidden="true" />
                          {t("library.exam")}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onSelect={share} className="min-h-11">
                        <Share2 aria-hidden="true" />
                        {t("share.dialogTitle")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={startRename} className="min-h-11">
                        <TextCursorInput aria-hidden="true" />
                        {t("common.rename")}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={startDelete} className="min-h-11">
                        <Trash2 aria-hidden="true" />
                        {t("common.delete")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ShareDialog
        setId={sharing?.id ?? null}
        setName={sharing?.name ?? ""}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSharing(null);
        }}
      />
    </div>
  );
}
