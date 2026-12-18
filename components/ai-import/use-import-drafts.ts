"use client";

import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import {
  draftKey,
  findDuplicates,
  isReady,
  parseParts,
  withMcqAnswer,
  withReadingAnswer,
  withoutReadingQuestion,
  type DraftByKind,
  type ImportKind,
  type McqDraft,
  type PartsResult,
  type ReadingDraft,
} from "@/lib/import";

/** The user's fixes to one parsed item. Kept by content, so they survive re-parsing while typing. */
interface Override {
  deleted?: boolean;
  /** MCQ: chosen option index. */
  answer?: number;
  /** Reading: answers set and questions removed, in the order the user did them. */
  readingOps?: ({ type: "answer"; question: number; answer: string } | { type: "remove"; question: number })[];
}

export interface DraftEntry<K extends ImportKind> {
  /** Stable id for React keys and fixes. */
  id: string;
  /** Position in the list, 1-based, for labels. */
  position: number;
  draft: DraftByKind[K];
}

const PARSE_DELAY_MS = 250;
const storageKey = (kind: ImportKind, mode: string) => `fastimq.import.parts.${kind}.${mode}`;

function readStored(key: string): string[] | null {
  try {
    const raw = sessionStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) && parsed.every((p) => typeof p === "string") && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStored(key: string, parts: string[]) {
  try {
    if (parts.every((p) => !p.trim())) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(parts));
  } catch {
    // Storage is a convenience only.
  }
}

/**
 * Pasted parts → parsed drafts (debounced, so typing never waits on parsing) →
 * the user's fixes applied. Parts are kept for the tab session in case the panel closes.
 */
/**
 * `fresh`: start empty instead of restoring the saved parts (a file was just dropped,
 * so earlier, never-added text must not be mixed in).
 */
export function useImportDrafts<K extends ImportKind>(kind: K, mode: string, initialText?: string, fresh = false) {
  const key = storageKey(kind, mode);
  const [parts, setParts] = useState<string[]>(() =>
    initialText ? [initialText] : fresh ? [""] : (readStored(key) ?? [""])
  );
  // The parsed result and the parts it was parsed from (parsing = they differ).
  const [parsed, setParsed] = useState<{ parts: string[]; result: PartsResult<K> }>(() => ({
    parts,
    result: parseParts(kind, parts),
  }));
  const result = parsed.result;
  const parsing = parsed.parts !== parts;
  const [overrides, setOverrides] = useState<Map<string, Override>>(() => new Map());

  useEffect(() => {
    const timer = setTimeout(() => {
      startTransition(() => setParsed({ parts, result: parseParts(kind, parts) }));
      writeStored(key, parts);
    }, PARSE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [kind, key, parts]);

  // Ids: the content signature plus how many times it appeared before (exact repeats differ).
  const entries = useMemo(() => {
    const seen = new Map<string, number>();
    const list: DraftEntry<K>[] = [];
    for (const item of result.items) {
      const base = draftKey(kind, item);
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      const id = `${base}#${n}`;
      const o = overrides.get(id);
      if (o?.deleted) continue;
      let draft = item;
      if (o && kind === "mcq" && o.answer !== undefined) {
        draft = withMcqAnswer(item as McqDraft, o.answer) as DraftByKind[K];
      }
      if (o && kind === "reading") {
        let r = item as ReadingDraft;
        for (const op of o.readingOps ?? []) {
          r = op.type === "answer" ? withReadingAnswer(r, op.question, op.answer) : withoutReadingQuestion(r, op.question);
        }
        draft = r as DraftByKind[K];
      }
      list.push({ id, position: list.length + 1, draft });
    }
    return list;
  }, [kind, result.items, overrides]);

  const update = useCallback((id: string, change: (o: Override) => Override) => {
    setOverrides((prev) => {
      const next = new Map(prev);
      next.set(id, change(prev.get(id) ?? {}));
      return next;
    });
  }, []);

  const remove = useCallback((id: string) => update(id, (o) => ({ ...o, deleted: true })), [update]);
  const setMcqAnswer = useCallback((id: string, answer: number) => update(id, (o) => ({ ...o, answer })), [update]);
  const setReadingAnswer = useCallback(
    (id: string, question: number, answer: string) =>
      update(id, (o) => ({ ...o, readingOps: [...(o.readingOps ?? []), { type: "answer", question, answer }] })),
    [update]
  );
  const removeReadingQuestion = useCallback(
    (id: string, question: number) =>
      update(id, (o) => ({ ...o, readingOps: [...(o.readingOps ?? []), { type: "remove", question }] })),
    [update]
  );

  const removeRepeats = useCallback(() => {
    const dups = findDuplicates(
      kind,
      entries.map((e) => e.draft)
    );
    setOverrides((prev) => {
      const next = new Map(prev);
      for (const i of dups) next.set(entries[i].id, { ...prev.get(entries[i].id), deleted: true });
      return next;
    });
  }, [kind, entries]);

  const ready = entries.filter((e) => isReady(e.draft));
  const duplicateCount = useMemo(
    () =>
      findDuplicates(
        kind,
        entries.map((e) => e.draft)
      ).length,
    [kind, entries]
  );

  const clearStored = useCallback(() => writeStored(key, []), [key]);

  return {
    parts,
    setParts,
    parsing,
    result,
    entries,
    ready,
    duplicateCount,
    remove,
    setMcqAnswer,
    setReadingAnswer,
    removeReadingQuestion,
    removeRepeats,
    clearStored,
  };
}
