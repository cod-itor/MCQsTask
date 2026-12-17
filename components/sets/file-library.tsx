"use client";

import type React from "react";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FilePlus2,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Play,
  Search,
  SearchX,
  Share2,
  TextCursorInput,
  Timer,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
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
import { cn } from "@/lib/utils";
import { setEditorReturn } from "@/lib/editor-return";
import { recordRecentFile } from "@/lib/recent-files";
import { useShortcuts } from "@/lib/use-shortcuts";
import { ShortcutsButton, ShortcutsDialog } from "@/components/shortcuts-dialog";
import type { AnyCategorySet, SetCategory } from "./use-set-actions";
import { DeleteSetDialog, NewFileDialog, RenameSetDialog, SET_TYPES, setType } from "./set-dialogs";

export type LibraryAction = "edit" | "practice" | "exam";
type Filter = "all" | SetCategory;
const FILTER_KEY = "fastimq:library-filter";

const EDITOR: Record<SetCategory, string> = {
  mcq: "/mcqs/input",
  reading: "/mcqs/reading-input",
  "Audio Flashcard": "/mcqs/listening-input",
};
const PRACTICE: Record<SetCategory, string> = {
  mcq: "/mcqs/practice",
  reading: "/mcqs/reading-practice",
  "Audio Flashcard": "/mcqs/listening-practice",
};

/** The editor to open after creating a file; ?import= opens its import panel. */
export const editorUrlFor = (category: SetCategory, purpose: "create" | "import" | "ai") =>
  purpose === "import" ? `${EDITOR[category]}?import=1` : purpose === "ai" ? `${EDITOR[category]}?import=ai` : EDITOR[category];

interface Row {
  set: AnyCategorySet;
  category: SetCategory;
  count: number;
  editedAt: number;
}

/** Opens the subjects drawer on phones (set up by the app layout). */
const openSubjectsDrawer = () => (window as { openMobileSidebar?: () => void }).openMobileSidebar?.();
const openCreateSubject = () => (window as { openCreateSubjectModal?: () => void }).openCreateSubjectModal?.();

/**
 * "My files": every file in the active subject, filtered by type and searchable.
 * Each row opens its editor; the rest (practice, exam, share, rename, delete) is in
 * its ⋯ menu, and each of those asks in a dialog.
 */
export function FileLibrary() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const ctx = useSubjects();
  const { subjects, activeSubjectId } = ctx;
  const subject = subjects.find((s) => s.id === activeSubjectId);
  const [filter, setFilterState] = useState<Filter>("all");
  const [showShortcuts, setShowShortcuts] = useState(false);

  // The type filter is remembered (this browser only).
  useEffect(() => {
    try {
      const saved = localStorage.getItem(FILTER_KEY);
      if (saved === "all" || saved === "mcq" || saved === "reading" || saved === "Audio Flashcard") setFilterState(saved);
    } catch {
      // Storage blocked: start with All.
    }
  }, []);
  const setFilter = (next: Filter) => {
    setFilterState(next);
    try {
      localStorage.setItem(FILTER_KEY, next);
    } catch {
      // Not remembered, that's fine.
    }
  };
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query.trim().toLocaleLowerCase());
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(LOCALE_INTL[locale], { dateStyle: "medium" }), [locale]);

  // Dialogs
  const [newFile, setNewFile] = useState<{ purpose: "create" | "import" | "ai"; category: SetCategory } | null>(null);
  const [renaming, setRenaming] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [sharing, setSharing] = useState<{ id: string; name: string } | null>(null);

  const rows = useMemo<Row[]>(() => {
    if (!activeSubjectId) return [];
    const of = (category: SetCategory, sets: AnyCategorySet[] | undefined) =>
      (sets ?? []).map((set) => ({ set, category, count: getSetCount(set), editedAt: getSetEditedAt(set) }));
    return [
      ...of("mcq", ctx.mcqSets[activeSubjectId]),
      ...of("reading", ctx.readingSets[activeSubjectId]),
      ...of("Audio Flashcard", ctx.listeningSets[activeSubjectId]),
    ].sort((a, b) => b.editedAt - a.editedAt); // the file you worked on last comes first
  }, [activeSubjectId, ctx.mcqSets, ctx.readingSets, ctx.listeningSets]);

  const countOf = (f: Filter) => (f === "all" ? rows.length : rows.filter((r) => r.category === f).length);
  const visible = rows.filter(
    (r) => (filter === "all" || r.category === filter) && (!search || r.set.name.toLocaleLowerCase().includes(search))
  );

  // These pages are client-only, so a full prefetch is safe and makes the click commit at once.
  const prefetch = (category: SetCategory) => {
    router.prefetch(EDITOR[category], { kind: "full" });
    router.prefetch(PRACTICE[category], { kind: "full" });
    if (category === "mcq") router.prefetch("/mcqs/exam", { kind: "full" });
  };

  const setActive = (category: SetCategory, id: string) => {
    if (category === "mcq") ctx.setActiveMcqSet(id);
    else if (category === "reading") ctx.setActiveReadingSet(id);
    else ctx.setActiveListeningSet(id);
  };

  const open = (row: Row, action: LibraryAction) => {
    setActive(row.category, row.set.id);
    setEditorReturn("/library");
    // Empty files always open in the editor.
    const go = row.count === 0 || action === "edit" ? "edit" : action;
    recordRecentFile({ subjectId: activeSubjectId ?? "", category: row.category, setId: row.set.id, action: go });
    router.push(go === "edit" ? EDITOR[row.category] : go === "exam" ? "/mcqs/exam" : PRACTICE[row.category]);
  };

  const newCategory: SetCategory = filter === "all" ? "mcq" : filter;

  // Desktop shortcuts: / search, N new file, I import, ? this list.
  useShortcuts(
    subject
      ? {
          "/": () => searchRef.current?.focus(),
          n: () => setNewFile({ purpose: "create", category: newCategory }),
          i: () => setNewFile({ purpose: "import", category: newCategory }),
          "?": () => setShowShortcuts(true),
        }
      : {}
  );

  if (subjects.length === 0) {
    return (
      <EmptyPanel
        icon={FolderPlus}
        title={t("mcqsPage.createFirstTitle")}
        description={t("mcqsPage.createFirstDescription")}
        action={
          <Button size="lg" className="h-11 rounded-full px-6" onClick={openCreateSubject}>
            <FolderPlus aria-hidden="true" />
            {t("mcqsPage.createSubject")}
          </Button>
        }
      />
    );
  }

  // The saved subject is restored after hydration: show the page's shape, not "Choose a subject".
  if (!subject && !ctx.isSelectionReady) {
    return (
      <div role="status" aria-busy="true">
        <span className="sr-only">{t("common.loading")}</span>
        <div aria-hidden="true">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-3 h-9 w-48" />
          <Skeleton className="mt-6 h-11 w-full rounded-xl" />
          <Skeleton className="mt-4 h-64 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!subject) {
    return (
      <EmptyPanel
        icon={FolderOpen}
        title={t("mcqsPage.chooseTitle")}
        description={t("filesPage.chooseDescription")}
        action={
          <Button size="lg" className="h-11 rounded-full px-6 md:hidden" onClick={openSubjectsDrawer}>
            <FolderOpen aria-hidden="true" />
            {t("mcqsPage.chooseSubject")}
          </Button>
        }
      />
    );
  }

  const filters: { value: Filter; label: string; icon?: React.ElementType; active: string }[] = [
    { value: "all", label: t("filesPage.filterAll"), active: "bg-foreground text-background" },
    ...SET_TYPES.map((type) => ({
      value: type.category as Filter,
      label: t(type.label),
      icon: type.icon,
      active: type.button,
    })),
  ];

  return (
    <div className="animate-in fade-in duration-300 motion-reduce:animate-none">
      {/* Header: which subject, what this page is, and the two main actions */}
      <header className="mb-6 flex flex-col gap-5 md:mb-8 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          {/* Which subject's files these are. Phones: tap to switch (desktop has the sidebar). */}
          <button
            type="button"
            onClick={openSubjectsDrawer}
            className="mb-3 inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border bg-card py-1.5 pr-3.5 pl-2.5 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:hidden"
            aria-label={t("filesPage.subjectButton", { name: subject.name })}
          >
            <FolderOpen className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{subject.name}</span>
            <span className="shrink-0 text-xs font-semibold text-primary">{t("filesPage.switch")}</span>
          </button>
          <p className="mb-1 hidden items-center gap-2 text-sm font-medium text-muted-foreground md:flex">
            <FolderOpen className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{subject.name}</span>
          </p>
          <h1 className="text-[clamp(1.75rem,2vw+1rem,2.25rem)] leading-tight font-bold tracking-tight">
            {t("filesPage.title")}
          </h1>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">{t("filesPage.description")}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
          <ShortcutsButton onClick={() => setShowShortcuts(true)} />
          <Button
            variant="outline"
            className="h-11 rounded-xl lg:h-10"
            onClick={() => setNewFile({ purpose: "import", category: newCategory })}
          >
            <Upload aria-hidden="true" />
            {t("filesPage.import")}
          </Button>
          <Button className="h-11 rounded-xl lg:h-10" onClick={() => setNewFile({ purpose: "create", category: newCategory })}>
            <FilePlus2 aria-hidden="true" />
            {t("filesPage.newFile")}
          </Button>
        </div>
      </header>

      {rows.length === 0 ? (
        <FirstFileState
          subjectName={subject.name}
          onCreate={(category) => setNewFile({ purpose: "create", category })}
          onImport={() => setNewFile({ purpose: "import", category: "mcq" })}
        />
      ) : (
        <>
          {/* Search and type filter */}
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative lg:w-72">
              <label htmlFor={searchId} className="sr-only">
                {t("filesPage.searchLabel")}
              </label>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                ref={searchRef}
                id={searchId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && query) {
                    e.preventDefault();
                    setQuery("");
                  }
                }}
                placeholder={t("filesPage.searchPlaceholder")}
                className="h-11 rounded-xl bg-card pr-10 pl-9 text-base lg:h-10 md:text-sm [&::-webkit-search-cancel-button]:hidden"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    searchRef.current?.focus();
                  }}
                  aria-label={t("filesPage.clearSearch")}
                  className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <div
              role="radiogroup"
              aria-label={t("library.tabsLabel")}
              className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:gap-2 lg:ml-auto"
            >
              {filters.map((f) => {
                const selected = filter === f.value;
                return (
                  <button
                    key={f.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setFilter(f.value)}
                    className={cn(
                      // Phones: four equal tiles (label over count). Wider: pills.
                      "inline-flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-xs font-medium active:scale-[0.97] motion-reduce:transition-none sm:h-11 sm:shrink-0 sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-4 sm:text-sm transition-[color,background-color,border-color,transform] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 lg:h-9",
                      selected ? cn("border-transparent", f.active) : "bg-card text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {f.icon ? <f.icon className="hidden size-4 sm:block" aria-hidden="true" /> : null}
                    <span className="max-w-full truncate">{f.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-xs tabular-nums",
                        selected ? "bg-white/20" : "bg-muted text-muted-foreground"
                      )}
                    >
                      {countOf(f.value)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {visible.length === 0 ? (
            search ? (
              <NoMatch
                icon={SearchX}
                title={t("filesPage.noMatchTitle", { query: query.trim() })}
                body={t("filesPage.noMatchBody")}
                action={
                  <Button variant="outline" className="h-11 lg:h-9" onClick={() => setQuery("")}>
                    {t("filesPage.clearSearch")}
                  </Button>
                }
              />
            ) : (
              <NoMatch
                icon={setType(newCategory).icon}
                tone={setType(newCategory).chip}
                title={t(
                  newCategory === "mcq"
                    ? "library.emptyMcq"
                    : newCategory === "reading"
                      ? "library.emptyReading"
                      : "library.emptyListening"
                )}
                body={t("library.emptyBody")}
                action={
                  <Button
                    className={cn("h-11 lg:h-9", setType(newCategory).button)}
                    onClick={() => setNewFile({ purpose: "create", category: newCategory })}
                  >
                    <FilePlus2 aria-hidden="true" />
                    {t("filesPage.newFile")}
                  </Button>
                }
              />
            )
          ) : (
            <ul
              className="divide-y overflow-hidden rounded-2xl border bg-card shadow-xs"
              aria-label={t("filesPage.listLabel")}
            >
              {visible.map((row) => (
                <FileRow
                  key={row.set.id}
                  row={row}
                  date={dateFormat.format(row.editedAt)}
                  onOpen={(action) => open(row, action)}
                  onPrefetch={() => prefetch(row.category)}
                  onShare={() => setSharing({ id: row.set.id, name: row.set.name })}
                  onRename={() => setRenaming(row)}
                  onDelete={() => setDeleting(row)}
                />
              ))}
            </ul>
          )}
        </>
      )}

      <ShortcutsDialog
        open={showShortcuts}
        onOpenChange={setShowShortcuts}
        shortcuts={[
          { keys: "/", label: t("home.shortcutSearch") },
          { keys: "N", label: t("home.shortcutNew") },
          { keys: "I", label: t("home.shortcutImport") },
          { keys: "?", label: t("home.shortcutHelp") },
        ]}
      />
      <NewFileDialog
        open={!!newFile}
        onOpenChange={(isOpen) => !isOpen && setNewFile(null)}
        category={newFile?.category ?? newCategory}
        purpose={newFile?.purpose}
        onCreated={(category, setId) => {
          setEditorReturn("/library");
          recordRecentFile({ subjectId: activeSubjectId ?? "", category, setId, action: "edit" });
          // The editor opens its import panel when asked to.
          router.push(editorUrlFor(category, newFile?.purpose ?? "create"));
        }}
      />
      <RenameSetDialog
        category={renaming?.category ?? "mcq"}
        set={renaming ? { id: renaming.set.id, name: renaming.set.name } : null}
        onOpenChange={(isOpen) => !isOpen && setRenaming(null)}
      />
      <DeleteSetDialog
        category={deleting?.category ?? "mcq"}
        set={deleting ? { id: deleting.set.id, name: deleting.set.name, count: deleting.count } : null}
        onOpenChange={(isOpen) => !isOpen && setDeleting(null)}
      />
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

function FileRow({
  row,
  date,
  onOpen,
  onPrefetch,
  onShare,
  onRename,
  onDelete,
}: {
  row: Row;
  date: string;
  onOpen: (action: LibraryAction) => void;
  onPrefetch: () => void;
  onShare: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const type = setType(row.category);
  const { set, count } = row;
  const isEmpty = count === 0;

  return (
    <li
      className="group relative flex items-center gap-1 pr-1.5 transition-colors hover:bg-accent/50 has-[>button:first-child:active]:bg-accent sm:gap-2 sm:pr-3"
      onPointerEnter={onPrefetch}
      onTouchStart={onPrefetch}
      onFocus={onPrefetch}
    >
      {/* The whole row opens the editor. */}
      <button
        type="button"
        onClick={() => onOpen("edit")}
        aria-label={t("library.openToEdit", { name: set.name })}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset sm:pl-4"
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none",
            type.chip
          )}
        >
          <type.icon className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{set.name}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className={cn("shrink-0 font-medium", isEmpty && "text-amber-700 dark:text-amber-400")}>
              {isEmpty ? t("filesPage.emptyFile") : t(type.count, { count })}
            </span>
            <span aria-hidden="true">·</span>
            <span className="sr-only">, </span>
            <span className="truncate">{t("library.edited", { date })}</span>
          </span>
        </span>
      </button>

      {/* Desktop: the main actions on the row. Phones: everything in the menu. */}
      {!isEmpty && (
        <Button
          variant="ghost"
          onClick={() => onOpen("practice")}
          className="hidden h-9 text-muted-foreground hover:text-foreground md:inline-flex"
        >
          <Play aria-hidden="true" />
          {t("library.practice")}
        </Button>
      )}
      <Button variant="outline" onClick={() => onOpen("edit")} className="hidden h-9 rounded-lg sm:inline-flex">
        <Pencil aria-hidden="true" />
        {isEmpty ? t("library.addContent") : t("common.edit")}
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("library.moreFor", { name: set.name })}
            className="size-11 shrink-0 rounded-xl text-muted-foreground hover:text-foreground lg:size-9"
          >
            <MoreHorizontal className="size-5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuItem onSelect={() => onOpen("edit")} className="min-h-11 lg:min-h-9">
            <Pencil aria-hidden="true" />
            {isEmpty ? t("library.addContent") : t("common.edit")}
          </DropdownMenuItem>
          {!isEmpty && (
            <DropdownMenuItem onSelect={() => onOpen("practice")} className="min-h-11 lg:min-h-9">
              <Play aria-hidden="true" />
              {t("library.practice")}
            </DropdownMenuItem>
          )}
          {!isEmpty && row.category === "mcq" && (
            <DropdownMenuItem onSelect={() => onOpen("exam")} className="min-h-11 lg:min-h-9">
              <Timer aria-hidden="true" />
              {t("library.exam")}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onShare} className="min-h-11 lg:min-h-9">
            <Share2 aria-hidden="true" />
            {t("share.dialogTitle")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onRename} className="min-h-11 lg:min-h-9">
            <TextCursorInput aria-hidden="true" />
            {t("common.rename")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={onDelete} className="min-h-11 lg:min-h-9">
            <Trash2 aria-hidden="true" />
            {t("common.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/** A subject with no files yet: say so, and offer the three types and import. */
function FirstFileState({
  subjectName,
  onCreate,
  onImport,
}: {
  subjectName: string;
  onCreate: (category: SetCategory) => void;
  onImport: () => void;
}) {
  const t = useT();
  return (
    <section className="rounded-2xl border border-dashed bg-card/50 p-5 text-center sm:p-10">
      <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <FilePlus2 className="size-7" aria-hidden="true" />
      </span>
      <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">{t("filesPage.firstTitle", { name: subjectName })}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-pretty text-muted-foreground">{t("filesPage.firstBody")}</p>
      <div className="mx-auto mt-6 grid max-w-2xl gap-2 sm:grid-cols-3">
        {SET_TYPES.map((type) => (
          <button
            key={type.category}
            type="button"
            onClick={() => onCreate(type.category)}
            className="flex min-h-14 items-center gap-3 rounded-xl border bg-background p-3 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:flex-col sm:items-center sm:p-4 sm:text-center dark:bg-input/30"
          >
            <span aria-hidden="true" className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", type.chip)}>
              <type.icon className="size-5" />
            </span>
            <span className="text-sm font-medium">{t("filesPage.newOfType", { type: t(type.label) })}</span>
          </button>
        ))}
      </div>
      <Button variant="link" className="mt-4 h-11" onClick={onImport}>
        <Upload aria-hidden="true" />
        {t("filesPage.importInstead")}
      </Button>
    </section>
  );
}

function NoMatch({
  icon: Icon,
  tone = "bg-muted text-muted-foreground",
  title,
  body,
  action,
}: {
  icon: React.ElementType;
  tone?: string;
  title: string;
  body: string;
  action: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed px-6 py-12 text-center">
      <span aria-hidden="true" className={cn("mb-3 flex size-12 items-center justify-center rounded-2xl", tone)}>
        <Icon className="size-6" />
      </span>
      <p className="font-medium [overflow-wrap:anywhere]">{title}</p>
      <p className="mt-1 mb-5 text-sm text-muted-foreground">{body}</p>
      {action}
    </div>
  );
}

export function EmptyPanel({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mx-auto mt-6 max-w-md animate-in rounded-2xl border border-dashed bg-card p-8 text-center fade-in slide-in-from-bottom-2 duration-300 md:p-10 motion-reduce:animate-none">
      <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Icon className="size-7" aria-hidden="true" />
      </span>
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 mb-6 text-sm text-pretty text-muted-foreground">{description}</p>
      {action}
    </div>
  );
}
