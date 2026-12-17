"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useSubjects } from "@/lib/subject-context";
import { OfflineError } from "@/lib/offline/require-online";
import { truncateName } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { ListeningSet, MCQSet, ReadingSet } from "@/lib/types";

export type SetCategory = "mcq" | "reading" | "Audio Flashcard";
export type AnyCategorySet = MCQSet | ReadingSet | ListeningSet;
type Pending = { type: "rename" | "delete" | "create"; id?: string } | null;
/** Where a failure message goes: a dialog shows it inside itself instead of a toast. */
type ActionOptions = { onError?: (message: string) => void };

/**
 * Create, rename, delete and open the files of one type in the active subject.
 * Shared by the library page and the file picker, with the same messages
 * and per-button progress.
 */
export function useSetActions(category: SetCategory) {
  const t = useT();
  const ctx = useSubjects();
  const subjectId = ctx.activeSubjectId;
  const [pending, setPending] = useState<Pending>(null);

  const sets: AnyCategorySet[] = !subjectId
    ? []
    : category === "mcq"
      ? (ctx.mcqSets[subjectId] ?? [])
      : category === "reading"
        ? (ctx.readingSets[subjectId] ?? [])
        : (ctx.listeningSets[subjectId] ?? []);

  /** Offline: say so; otherwise the action's own message. */
  const failure = (err: unknown, fallback: string) => (err instanceof OfflineError ? err.message : fallback);
  const report = (message: string, opts?: ActionOptions) =>
    opts?.onError ? opts.onError(message) : toast.error(message);

  const setActive = (id: string) => {
    if (category === "mcq") ctx.setActiveMcqSet(id);
    else if (category === "reading") ctx.setActiveReadingSet(id);
    else ctx.setActiveListeningSet(id);
  };

  /** Creates a file and makes it active. Returns its id, or null when it failed (already reported). */
  const create = async (name: string, opts?: ActionOptions): Promise<string | null> => {
    if (!subjectId) return null;
    const finalName = name.trim() || t("sets.defaultName", { number: sets.length + 1 });
    setPending({ type: "create" });
    try {
      const id =
        category === "mcq"
          ? await ctx.createMcqSet(subjectId, finalName)
          : category === "reading"
            ? await ctx.createReadingSet(subjectId, finalName)
            : await ctx.createListeningSet(subjectId, finalName);
      setActive(id);
      toast.success(t("sets.created", { name: truncateName(finalName) }));
      return id;
    } catch (err) {
      report(failure(err, t("sets.createFailed")), opts);
      return null;
    } finally {
      setPending(null);
    }
  };

  /** Renames a file. Resolves true when done (or nothing changed), false when it failed. */
  const rename = async (id: string, name: string, opts?: ActionOptions): Promise<boolean> => {
    const trimmed = name.trim();
    const current = sets.find((s) => s.id === id);
    if (!subjectId || !trimmed || trimmed === current?.name) return true;
    setPending({ type: "rename", id });
    try {
      if (category === "mcq") await ctx.renameMcqSet(subjectId, id, trimmed);
      else if (category === "reading") await ctx.renameReadingSet(subjectId, id, trimmed);
      else await ctx.renameListeningSet(subjectId, id, trimmed);
      toast.success(t("sets.renamed", { name: truncateName(trimmed) }));
      return true;
    } catch (err) {
      report(failure(err, t("sets.renameFailed")), opts);
      return false;
    } finally {
      setPending(null);
    }
  };

  /** Deletes a file. Resolves true when done, false when it failed. */
  const remove = async (id: string, opts?: ActionOptions): Promise<boolean> => {
    if (!subjectId) return false;
    const name = sets.find((s) => s.id === id)?.name ?? t("sets.fileFallback");
    setPending({ type: "delete", id });
    try {
      if (category === "mcq") await ctx.deleteMcqSet(subjectId, id);
      else if (category === "reading") await ctx.deleteReadingSet(subjectId, id);
      else await ctx.deleteListeningSet(subjectId, id);
      toast.success(t("sets.deleted", { name: truncateName(name) }));
      return true;
    } catch (err) {
      report(failure(err, t("sets.deleteFailed")), opts);
      return false;
    } finally {
      setPending(null);
    }
  };

  const isPending = (type: "rename" | "delete" | "create", id?: string) =>
    pending?.type === type && (id === undefined || pending.id === id);

  return { sets, setActive, create, rename, remove, pending, isPending };
}
