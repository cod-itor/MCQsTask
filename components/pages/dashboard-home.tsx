"use client";

import type React from "react";
import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, FilePlus2, Files, FolderOpen, Pencil, Play, Sparkles, Timer, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSubjects } from "@/lib/subject-context";
import { useUserName } from "@/lib/user-context";
import { recordRecentFile, useRecentFiles, type RecentAction, type RecentCategory } from "@/lib/recent-files";
import { getSetCount, getSetEditedAt, type AnySet } from "@/lib/set-meta";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/translate";
import { cn, truncateName } from "@/lib/utils";
import { setType } from "@/components/sets/set-dialogs";

const EDITOR: Record<RecentCategory, string> = {
  mcq: "/mcqs/input",
  reading: "/mcqs/reading-input",
  "Audio Flashcard": "/mcqs/listening-input",
};
const PRACTICE: Record<RecentCategory, string> = {
  mcq: "/mcqs/practice",
  reading: "/mcqs/reading-practice",
  "Audio Flashcard": "/mcqs/listening-practice",
};

/** Soft background wash per type, for the big cards. */
const WASH: Record<RecentCategory, string> = {
  mcq: "from-blue-500/12 via-blue-500/5 to-transparent dark:from-blue-500/20",
  reading: "from-emerald-500/12 via-emerald-500/5 to-transparent dark:from-emerald-500/20",
  "Audio Flashcard": "from-violet-500/12 via-violet-500/5 to-transparent dark:from-violet-500/20",
};

export interface DashboardFile {
  category: RecentCategory;
  set: AnySet;
  count: number;
  /** What to do on one tap: what you did last time (practice when it has content). */
  action: RecentAction;
  /** When you last opened it here, or when it last changed. */
  at: number;
  opened: boolean;
}

/** The subject's files you used lately, newest first (opened here first, then recently edited). */
export function useDashboardFiles(): DashboardFile[] {
  const { activeSubjectId, mcqSets, readingSets, listeningSets } = useSubjects();
  const recent = useRecentFiles();
  return useMemo(() => {
    if (!activeSubjectId) return [];
    const byKey = new Map<string, { category: RecentCategory; set: AnySet }>();
    const add = (category: RecentCategory, sets: AnySet[] | undefined) =>
      (sets ?? []).forEach((set) => byKey.set(`${category}:${set.id}`, { category, set }));
    add("mcq", mcqSets[activeSubjectId]);
    add("reading", readingSets[activeSubjectId]);
    add("Audio Flashcard", listeningSets[activeSubjectId]);

    const files: DashboardFile[] = [];
    const seen = new Set<string>();
    for (const r of recent) {
      const key = `${r.category}:${r.setId}`;
      const hit = r.subjectId === activeSubjectId ? byKey.get(key) : undefined;
      if (!hit || seen.has(key)) continue;
      seen.add(key);
      const count = getSetCount(hit.set);
      files.push({ ...hit, count, action: count === 0 ? "edit" : r.action, at: r.at, opened: true });
    }
    const rest = [...byKey.entries()]
      .filter(([key]) => !seen.has(key))
      .map(([, v]) => v)
      .sort((a, b) => getSetEditedAt(b.set) - getSetEditedAt(a.set));
    for (const v of rest) {
      const count = getSetCount(v.set);
      files.push({ ...v, count, action: count === 0 ? "edit" : "practice", at: getSetEditedAt(v.set), opened: false });
    }
    return files;
  }, [activeSubjectId, mcqSets, readingSets, listeningSets, recent]);
}

/** Opens a file (makes it active, remembers it) in its practice mode or editor. */
export function useOpenFile() {
  const router = useRouter();
  const ctx = useSubjects();
  return (category: RecentCategory, setId: string, action: RecentAction) => {
    if (category === "mcq") ctx.setActiveMcqSet(setId);
    else if (category === "reading") ctx.setActiveReadingSet(setId);
    else ctx.setActiveListeningSet(setId);
    recordRecentFile({ subjectId: ctx.activeSubjectId ?? "", category, setId, action });
    router.push(action === "edit" ? EDITOR[category] : action === "exam" ? "/mcqs/exam" : PRACTICE[category]);
  };
}

const noSubscribe = () => () => {};

/** "Good morning, Dara": by the clock after hydration, a plain "Hi" on the server. */
function useGreeting() {
  const t = useT();
  const name = useUserName();
  const hour = useSyncExternalStore(noSubscribe, () => new Date().getHours(), () => -1);
  if (!name) return t("home.greetNoName");
  const short = truncateName(name, 24);
  const key: MessageKey =
    hour < 0 ? "home.greetHi" : hour < 12 ? "home.greetMorning" : hour < 18 ? "home.greetAfternoon" : "home.greetEvening";
  return t(key, { name: short });
}

/** "5 minutes ago", "yesterday" — our own strings, so Khmer reads right everywhere. */
function useRelativeTime() {
  const t = useT();
  const now = useSyncExternalStore(noSubscribe, () => Math.floor(Date.now() / 60000) * 60000, () => 0);
  return (at: number) => {
    if (!now) return "";
    const minutes = Math.max(0, Math.round((now - at) / 60000));
    if (minutes < 1) return t("home.justNow");
    if (minutes < 60) return t("home.minutesAgo", { count: minutes });
    const hours = Math.round(minutes / 60);
    if (hours < 24) return t("home.hoursAgo", { count: hours });
    const days = Math.round(hours / 24);
    return days === 1 ? t("home.yesterday") : t("home.daysAgo", { count: days });
  };
}

interface HomeHeaderProps {
  subjectName: string;
  counts: { mcq: number; reading: number; listening: number };
  onSwitchSubject?: () => void;
  onNewFile: () => void;
  onImport: () => void;
  onCreateWithAi: () => void;
  shortcutsButton?: React.ReactNode;
}

/** Greeting, what's in this subject, and the quick actions. */
export function HomeHeader({
  subjectName,
  counts,
  onSwitchSubject,
  onNewFile,
  onImport,
  onCreateWithAi,
  shortcutsButton,
}: HomeHeaderProps) {
  const t = useT();
  const greeting = useGreeting();
  const quick =
    "group h-auto min-h-12 flex-col gap-1 rounded-2xl px-3 py-2.5 text-xs font-semibold transition-transform active:scale-[0.97] motion-reduce:transition-none sm:flex-row sm:gap-2 sm:text-sm";
  return (
    <header className="mb-6 animate-in fade-in slide-in-from-bottom-1 duration-300 motion-reduce:animate-none md:mb-8">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-[clamp(1.6rem,2vw+1rem,2.4rem)] leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">
            {greeting}
          </h1>
          <p className="mt-1 text-pretty text-muted-foreground [overflow-wrap:anywhere]">
            {t("home.subline", { subject: subjectName })}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {onSwitchSubject ? (
              <button
                type="button"
                onClick={onSwitchSubject}
                className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border bg-card py-1.5 pr-3.5 pl-2.5 font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:hidden"
                aria-label={t("filesPage.subjectButton", { name: subjectName })}
              >
                <FolderOpen className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="truncate">{subjectName}</span>
                <span className="shrink-0 text-xs font-semibold text-primary">{t("filesPage.switch")}</span>
              </button>
            ) : null}
            <span className="rounded-full bg-blue-500/10 px-3 py-1 font-medium text-blue-700 dark:text-blue-300">
              {t("mcqsPage.countMcqs", { count: counts.mcq })}
            </span>
            <span className="rounded-full bg-emerald-500/10 px-3 py-1 font-medium text-emerald-700 dark:text-emerald-300">
              {t("mcqsPage.countPassages", { count: counts.reading })}
            </span>
            <span className="rounded-full bg-violet-500/10 px-3 py-1 font-medium text-violet-700 dark:text-violet-300">
              {t("mcqsPage.countWords", { count: counts.listening })}
            </span>
          </div>
        </div>

        {/* Quick actions */}
        <div className="flex items-center gap-2">
          <div className="grid flex-1 grid-cols-3 gap-2 lg:flex lg:flex-none">
            <Button className={quick} onClick={onNewFile}>
              <FilePlus2 className="size-5 sm:size-4" aria-hidden="true" />
              {t("home.quickNew")}
            </Button>
            <Button
              variant="outline"
              className={cn(quick, "border-violet-500/30 bg-violet-500/5 text-violet-700 hover:bg-violet-500/10 hover:text-violet-800 dark:text-violet-300")}
              onClick={onCreateWithAi}
            >
              <Sparkles className="size-5 transition-transform group-hover:rotate-12 sm:size-4 motion-reduce:transition-none" aria-hidden="true" />
              {t("home.quickAi")}
            </Button>
            <Button variant="outline" className={quick} onClick={onImport}>
              <Upload className="size-5 sm:size-4" aria-hidden="true" />
              {t("home.quickImport")}
            </Button>
          </div>
          {shortcutsButton}
        </div>
      </div>
    </header>
  );
}

/** The one file to pick up again, with a one-tap resume. */
export function ContinueCard({ file, onOpen }: { file: DashboardFile; onOpen: (action: RecentAction) => void }) {
  const t = useT();
  const relative = useRelativeTime();
  const type = setType(file.category);
  const when = relative(file.at);
  const resume =
    file.action === "edit"
      ? { label: t("home.continueEditing"), icon: Pencil, action: "edit" as const }
      : file.action === "exam"
        ? { label: t("home.resumeExam"), icon: Timer, action: "exam" as const }
        : { label: t("home.resumePractice"), icon: Play, action: "practice" as const };

  return (
    <section
      aria-labelledby="continue-heading"
      className={cn(
        "group relative mb-8 overflow-hidden rounded-3xl border bg-card bg-gradient-to-br p-5 shadow-xs animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none sm:p-6",
        WASH[file.category]
      )}
    >
      {/* Decorative: a big faint type icon in the corner. */}
      <type.icon
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -right-6 -bottom-8 size-40 opacity-[0.07] transition-transform duration-500 group-hover:-rotate-6 motion-reduce:transition-none",
          type.chip.split(" ").filter((c) => c.startsWith("text-") || c.startsWith("dark:text-")).join(" ")
        )}
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <span aria-hidden="true" className={cn("flex size-14 shrink-0 items-center justify-center rounded-2xl", type.chip)}>
          <type.icon className="size-7" />
        </span>
        <div className="min-w-0 flex-1">
          <p id="continue-heading" className="text-sm font-semibold text-muted-foreground">
            {t(file.opened ? "home.continueEyebrow" : "home.startEyebrow")}
          </p>
          <h2 className="mt-0.5 truncate text-xl font-bold tracking-tight sm:text-2xl">{file.set.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {file.count === 0 ? t("filesPage.emptyFile") : t(type.count, { count: file.count })}
            {when ? (
              <>
                <span aria-hidden="true"> · </span>
                <span className="sr-only">, </span>
                {t(file.opened ? "home.openedAgo" : "home.editedAgo", { time: when })}
              </>
            ) : null}
          </p>
        </div>
        <div className="flex gap-2 sm:shrink-0">
          <Button
            onClick={() => onOpen(resume.action)}
            className={cn("h-12 flex-1 rounded-xl px-5 text-base shadow-sm transition-transform active:scale-[0.97] motion-reduce:transition-none sm:flex-none", type.button)}
          >
            <resume.icon aria-hidden="true" />
            {resume.label}
          </Button>
          {resume.action !== "edit" ? (
            <Button
              variant="outline"
              onClick={() => onOpen("edit")}
              className="h-12 rounded-xl bg-background/70 px-4 transition-transform active:scale-[0.97] motion-reduce:transition-none"
              aria-label={t("library.openToEdit", { name: file.set.name })}
            >
              <Pencil aria-hidden="true" />
              <span className="hidden sm:inline">{t("common.edit")}</span>
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** A subject without files: a friendly start, with the three ways in. */
export function FirstFilePrompt({
  subjectName,
  onNewFile,
  onImport,
  onCreateWithAi,
}: {
  subjectName: string;
  onNewFile: () => void;
  onImport: () => void;
  onCreateWithAi: () => void;
}) {
  const t = useT();
  return (
    <section className="relative mb-8 overflow-hidden rounded-3xl border border-dashed bg-card p-6 text-center sm:p-10">
      {/* Illustration: three type tiles fanned out. */}
      <div aria-hidden="true" className="relative mx-auto mb-5 h-20 w-40">
        {(["reading", "mcq", "Audio Flashcard"] as const).map((category, i) => {
          const type = setType(category);
          return (
            <span
              key={category}
              className={cn(
                "absolute top-2 flex size-16 items-center justify-center rounded-2xl border bg-card shadow-sm",
                i === 0 && "left-0 -rotate-12",
                i === 1 && "left-12 z-10 -translate-y-2",
                i === 2 && "right-0 rotate-12"
              )}
            >
              <span className={cn("flex size-11 items-center justify-center rounded-xl", type.chip)}>
                <type.icon className="size-6" />
              </span>
            </span>
          );
        })}
      </div>
      <h2 className="text-xl font-bold tracking-tight [overflow-wrap:anywhere]">{t("home.noFilesTitle", { subject: subjectName })}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-pretty text-muted-foreground">{t("home.noFilesBody")}</p>
      <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
        <Button className="h-11 rounded-xl px-5" onClick={onNewFile}>
          <FilePlus2 aria-hidden="true" />
          {t("home.quickNew")}
        </Button>
        <Button variant="outline" className="h-11 rounded-xl px-5" onClick={onImport}>
          <Upload aria-hidden="true" />
          {t("home.quickImport")}
        </Button>
        <Button variant="ghost" className="h-11 rounded-xl px-5 text-violet-700 dark:text-violet-300" onClick={onCreateWithAi}>
          <Sparkles aria-hidden="true" />
          {t("home.quickAi")}
        </Button>
      </div>
    </section>
  );
}

/** A row of the other recently used files; one tap does what you did last time. */
export function RecentFiles({ files, onOpen }: { files: DashboardFile[]; onOpen: (file: DashboardFile) => void }) {
  const t = useT();
  const relative = useRelativeTime();
  if (files.length === 0) return null;
  return (
    <section aria-labelledby="recent-heading" className="mt-10">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="recent-heading" className="text-lg font-semibold">
          {t("home.recentHeading")}
        </h2>
        <Button asChild variant="ghost" className="group h-11 rounded-full px-3 text-primary hover:text-primary md:h-9">
          <Link href="/library" prefetch>
            <Files aria-hidden="true" />
            {t("home.allFiles")}
            <ArrowRight className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
          </Link>
        </Button>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {files.map((file) => {
          const type = setType(file.category);
          const when = relative(file.at);
          return (
            <li key={`${file.category}:${file.set.id}`} className="min-w-0">
              <button
                type="button"
                onClick={() => onOpen(file)}
                className="flex min-h-16 w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left transition-[transform,box-shadow,border-color] outline-none hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <span aria-hidden="true" className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", type.chip)}>
                  <type.icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{file.set.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {file.count === 0 ? t("filesPage.emptyFile") : t(type.count, { count: file.count })}
                    {when ? ` · ${when}` : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
