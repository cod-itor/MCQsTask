import type { ListeningSet, MCQSet, ReadingSet, Subject } from "./types"
import { isSetContentLoaded } from "./set-meta"

// Pure helpers behind lib/subject-context.tsx (unit-tested in tests/subject-state.test.ts).

/** Epoch ms of a date from the server (Date, string or number). */
export const toTime = (value: unknown) => (value === undefined || value === null ? undefined : new Date(value as string).getTime());

/**
 * Builds the client state from the server's subjects. A set arrives either with its
 * content (the offline page's local copy) or with metadata only: its `count`, empty
 * items and `contentLoaded: false` until ensureSetContent loads it.
 */
export function processDbSubjects(initialDbSubjects: any[]) {
  const newSubjects: Subject[] = [];
  const newMcqSets: Record<string, MCQSet[]> = {};
  const newReadingSets: Record<string, ReadingSet[]> = {};
  const newListeningSets: Record<string, ListeningSet[]> = {};

  initialDbSubjects.forEach(s => {
    let mcqCount = 0;
    newMcqSets[s.id] = [];
    newReadingSets[s.id] = [];
    newListeningSets[s.id] = [];

    if (s.practiceSets) {
      s.practiceSets.forEach((ps: any) => {
        const hasContent = ps.content !== undefined;
        // Content is JSON from the database: never assume its shape.
        const items = hasContent && Array.isArray(ps.content) ? ps.content : [];
        const base = {
          id: ps.id,
          subjectId: s.id,
          name: ps.title,
          createdAt: new Date(ps.createdAt).getTime(),
          updatedAt: toTime(ps.updatedAt),
          count: hasContent ? items.length : Number(ps.count ?? 0),
          ...(hasContent ? {} : { contentLoaded: false as const }),
        };
        if (ps.type === 'mcq') {
          mcqCount += base.count;
          newMcqSets[s.id].push({ ...base, mcqs: items });
        } else if (ps.type === 'reading') {
          newReadingSets[s.id].push({ ...base, passages: items });
        } else if (ps.type === 'listening') {
          newListeningSets[s.id].push({ ...base, questions: items });
        }
      });
    }

    newSubjects.push({
      id: s.id,
      name: s.name,
      isFavorite: s.isFavorite ?? false,
      createdAt: new Date(s.createdAt).getTime(),
      mcqCount
    });
  });

  return { newSubjects, newMcqSets, newReadingSets, newListeningSets };
}

/**
 * A newer server snapshot (metadata only) keeps the content the client already
 * loaded for sets that haven't changed since; changed sets load again when opened.
 */
export function keepLoadedContent<T extends MCQSet | ReadingSet | ListeningSet>(
  prev: Record<string, T[]>,
  next: Record<string, T[]>
): Record<string, T[]> {
  const loaded = new Map<string, T>();
  Object.values(prev).forEach((sets) =>
    sets.forEach((set) => {
      if (isSetContentLoaded(set)) loaded.set(set.id, set);
    })
  );
  if (loaded.size === 0) return next;
  const merged: Record<string, T[]> = {};
  for (const [subjectId, sets] of Object.entries(next)) {
    merged[subjectId] = sets.map((set) => {
      const old = loaded.get(set.id);
      if (!old || isSetContentLoaded(set)) return set;
      const unchanged = old.updatedAt === undefined || set.updatedAt === undefined || old.updatedAt >= set.updatedAt;
      if (!unchanged) return set;
      // The new metadata (name, count, dates) with the content already loaded.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { contentLoaded, mcqs, passages, questions, ...meta } = set as T & Partial<MCQSet & ReadingSet & ListeningSet>;
      return { ...old, ...meta };
    });
  }
  return merged;
}
