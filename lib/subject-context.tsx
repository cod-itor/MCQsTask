"use client";

import type React from "react";
import { createContext, useCallback, useContext, useState, useEffect, useMemo, useRef } from "react";
import type { Subject, MCQ, ReadingPassage, MCQSet, ReadingSet, ListeningSet, ListeningQuestion } from "./types";
import * as db from "./actions/db";
import { toast } from "sonner";
import { readLocaleCookie, useT } from "./i18n/client";
import { translate } from "./i18n/translate";
import { OfflineError, requireOnline } from "./offline/require-online";

// Server actions fail fast with a clear, translated message when there's no connection
// (instead of a generic network error). Reading data offline still works.
const offlineMessage = () => translate(readLocaleCookie() ?? "en", "offline.saveNeedsConnection");
const createDbSubject = requireOnline(db.createSubject, offlineMessage);
const deleteDbSubject = requireOnline(db.deleteSubject, offlineMessage);
const renameDbSubject = requireOnline(db.renameSubject, offlineMessage);
const toggleDbFavoriteSubject = requireOnline(db.toggleFavoriteSubject, offlineMessage);
const savePracticeSet = requireOnline(db.savePracticeSet, offlineMessage);
const updatePracticeSet = requireOnline(db.updatePracticeSet, offlineMessage);
const deletePracticeSet = requireOnline(db.deletePracticeSet, offlineMessage);
const openNeedsConnection = () => translate(readLocaleCookie() ?? "en", "offline.openNeedsConnection");
const loadPracticeSetContent = requireOnline(db.getPracticeSetContent, openNeedsConnection);
import { hostInlineImages } from "./image-upload";
import { SaveValidationError } from "./save-error";
import { getSetCount, isSetContentLoaded } from "./set-meta";
import { keepLoadedContent, processDbSubjects, toTime } from "./subject-state";

interface SubjectContextType {
  subjects: Subject[];
  activeSubjectId: string | null;
  activeMcqSetId: string | null;
  activeReadingSetId: string | null;
  activeListeningSetId: string | null;
  mcqSets: Record<string, MCQSet[]>;
  readingSets: Record<string, ReadingSet[]>;
  listeningSets: Record<string, ListeningSet[]>;
  /** False until the saved subject/file selection has been restored after mount. */
  isSelectionReady: boolean;
  
  setActiveSubject: (id: string | null) => void;
  setActiveMcqSet: (id: string | null) => void;
  setActiveReadingSet: (id: string | null) => void;
  setActiveListeningSet: (id: string | null) => void;
  
  createSubject: (name: string) => Promise<string>;
  renameSubject: (id: string, newName: string) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  
  createMcqSet: (subjectId: string, name: string, initialMcqs?: MCQ[]) => Promise<string>;
  updateMcqSet: (subjectId: string, setId: string, mcqs: MCQ[]) => Promise<void>;
  renameMcqSet: (subjectId: string, setId: string, newName: string) => Promise<void>;
  deleteMcqSet: (subjectId: string, setId: string) => Promise<void>;
  getMcqSet: (subjectId: string | null, setId: string | null) => MCQSet | null;
  
  createReadingSet: (subjectId: string, name: string, initialPassages?: ReadingPassage[]) => Promise<string>;
  updateReadingSet: (subjectId: string, setId: string, passages: ReadingPassage[]) => Promise<void>;
  renameReadingSet: (subjectId: string, setId: string, newName: string) => Promise<void>;
  deleteReadingSet: (subjectId: string, setId: string) => Promise<void>;
  getReadingSet: (subjectId: string | null, setId: string | null) => ReadingSet | null;

  createListeningSet: (subjectId: string, name: string, initialQuestions?: ListeningQuestion[]) => Promise<string>;
  /** Saves the words (new images are uploaded to Storage first) and returns what was saved. */
  updateListeningSet: (subjectId: string, setId: string, questions: ListeningQuestion[]) => Promise<ListeningQuestion[]>;
  renameListeningSet: (subjectId: string, setId: string, newName: string) => Promise<void>;
  deleteListeningSet: (subjectId: string, setId: string) => Promise<void>;
  getListeningSet: (subjectId: string | null, setId: string | null) => ListeningSet | null;

  /** Only the sets whose content is loaded (see ensureSetContent). */
  getMcqsForSubject: (subjectId: string | null) => MCQ[];
  /** Only the sets whose content is loaded (see ensureSetContent). */
  getReadingPassagesForSubject: (subjectId: string | null) => ReadingPassage[];

  /**
   * Loads a set's content if it isn't loaded yet (sets arrive with metadata only).
   * Safe to call repeatedly: resolves at once when loaded, shares a load in progress,
   * and rejects when the content can't be loaded.
   */
  ensureSetContent: (setId: string) => Promise<void>;
  /** Sets whose content is being loaded. */
  loadingSetIds: ReadonlySet<string>;
}

const SubjectContext = createContext<SubjectContextType | undefined>(undefined);

// Remembers the selected subject and files across page refreshes (per browser).
const SELECTION_STORAGE_KEY = "ditor:selection";

/** The content the server saved (same length as what was sent), else what was sent. */
function savedContent<T>(content: unknown, sent: T[]): T[] {
  return Array.isArray(content) && content.length === sent.length ? (content as T[]) : sent;
}

/** The content a save returned (a rename returns none). */
function contentOf(saved: object): unknown {
  return "content" in saved ? saved.content : undefined;
}

/** A saved set's new count and change time. */
function savedMeta(saved: { updatedAt?: unknown }, items: unknown[]) {
  return { count: items.length, updatedAt: toTime(saved.updatedAt) };
}

export function SubjectProvider({ 
  children,
  initialDbSubjects = [],
  serverFetchedAt = 0,
  readOnly = false,
}: { 
  children: React.ReactNode
  initialDbSubjects?: any[]
  /** Server time (ms) when initialDbSubjects was read. */
  serverFetchedAt?: number
  /**
   * Local copy only (the offline page): every change is refused, so a stale copy
   * can never overwrite the server's version.
   */
  readOnly?: boolean
}) {
  const t = useT();
  const assertWritable = () => {
    if (readOnly) throw new OfflineError(t("offline.readOnly"));
  };
  // Only needed for the initial state: compute it once, not on every render.
  const [initialData] = useState(() => processDbSubjects(initialDbSubjects));

  // Freshness guards for server snapshots (see the sync effect below).
  const lastSyncedAtRef = useRef(serverFetchedAt);
  const lastMutationAtRef = useRef(0);

  /**
   * Checks a server action result and records when the change was committed.
   * No result means the action redirected (the session expired).
   */
  const track = <T,>(result: T): Exclude<NonNullable<T>, { error: string }> => {
    if (!result) throw new Error(t("auth.login.sessionExpired"));
    // The server refused the save with a reason the user can fix (e.g. "Question 3: …").
    const refusal = (result as { error?: unknown }).error;
    if (typeof refusal === "string") throw new SaveValidationError(refusal);
    const serverTime = (result as { serverTime?: unknown }).serverTime;
    if (typeof serverTime === "number" && serverTime > lastMutationAtRef.current) {
      lastMutationAtRef.current = serverTime;
    }
    return result as Exclude<NonNullable<T>, { error: string }>;
  };

  const [subjects, setSubjects] = useState<Subject[]>(initialData.newSubjects);
  const [activeSubjectId, setActiveSubjectId] = useState<string | null>(null);
  const [activeMcqSetId, setActiveMcqSetId] = useState<string | null>(null);
  const [activeReadingSetId, setActiveReadingSetId] = useState<string | null>(null);
  const [activeListeningSetId, setActiveListeningSetId] = useState<string | null>(null);
  
  const [mcqSets, setMcqSets] = useState<Record<string, MCQSet[]>>(initialData.newMcqSets);
  const [readingSets, setReadingSets] = useState<Record<string, ReadingSet[]>>(initialData.newReadingSets);
  const [listeningSets, setListeningSets] = useState<Record<string, ListeningSet[]>>(initialData.newListeningSets);
  const [isSelectionReady, setIsSelectionReady] = useState(false);
  const [loadingSetIds, setLoadingSetIds] = useState<ReadonlySet<string>>(() => new Set());
  // Content loads in progress, shared by everyone asking for the same set.
  const contentLoadsRef = useRef(new Map<string, Promise<void>>());

  // Restore the saved selection after mount (localStorage isn't available on the server).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SELECTION_STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : null;
      const subjectId = typeof saved?.subjectId === "string" ? saved.subjectId : null;
      if (subjectId && subjects.some((s) => s.id === subjectId)) {
        const existing = (sets: Record<string, { id: string }[]>, id: unknown) =>
          typeof id === "string" && (sets[subjectId] || []).some((set) => set.id === id) ? id : null;
        setActiveSubjectId(subjectId);
        setActiveMcqSetId(existing(mcqSets, saved.mcqSetId));
        setActiveReadingSetId(existing(readingSets, saved.readingSetId));
        setActiveListeningSetId(existing(listeningSets, saved.listeningSetId));
      }
    } catch {
      // Ignore unreadable or blocked storage.
    }
    setIsSelectionReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save the selection whenever it changes.
  useEffect(() => {
    if (!isSelectionReady) return;
    try {
      localStorage.setItem(
        SELECTION_STORAGE_KEY,
        JSON.stringify({
          subjectId: activeSubjectId,
          mcqSetId: activeMcqSetId,
          readingSetId: activeReadingSetId,
          listeningSetId: activeListeningSetId,
        })
      );
    } catch {
      // Ignore blocked storage.
    }
  }, [isSelectionReady, activeSubjectId, activeMcqSetId, activeReadingSetId, activeListeningSetId]);

  // Sync state from server initialDbSubjects if it changes, but only when that
  // snapshot is newer than what the client already has. An older copy (e.g. a page
  // restored by back/forward navigation, or data read before our latest save) is
  // ignored so it can never overwrite newer client state.
  useEffect(() => {
    if (serverFetchedAt <= lastSyncedAtRef.current || serverFetchedAt <= lastMutationAtRef.current) {
      return;
    }
    lastSyncedAtRef.current = serverFetchedAt;
    try {
      const data = processDbSubjects(initialDbSubjects);
      setSubjects(data.newSubjects);
      // Content already loaded on this device is kept while the set is unchanged.
      setMcqSets((prev) => keepLoadedContent(prev, data.newMcqSets));
      setReadingSets((prev) => keepLoadedContent(prev, data.newReadingSets));
      setListeningSets((prev) => keepLoadedContent(prev, data.newListeningSets));
    } catch (err) {
      console.error(err);
      toast.error(t("subjects.refreshFailed"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDbSubjects, serverFetchedAt]);

  const updateSubjectMcqCount = (subjectId: string, currentMcqSets: Record<string, MCQSet[]>) => {
    setSubjects(prev => prev.map(s => {
      if (s.id !== subjectId) return s;
      const sets = currentMcqSets[subjectId] || [];
      const totalCount = sets.reduce((sum, set) => sum + getSetCount(set), 0);
      return { ...s, mcqCount: totalCount };
    }));
  };

  /** Puts loaded content into a set that is still waiting for it (never over newer local changes). */
  const fillContent = <T extends MCQSet | ReadingSet | ListeningSet>(
    prev: Record<string, T[]>,
    setId: string,
    contentUpdatedAt: number,
    withContent: (set: T) => T
  ): Record<string, T[]> => {
    for (const [subjectId, sets] of Object.entries(prev)) {
      const index = sets.findIndex((set) => set.id === setId);
      if (index === -1) continue;
      const current = sets[index];
      // Already loaded or saved here, or the server has a newer version (it loads again).
      if (isSetContentLoaded(current) || (current.updatedAt ?? 0) > contentUpdatedAt) return prev;
      const next = [...sets];
      next[index] = withContent(sets[index]);
      return { ...prev, [subjectId]: next };
    }
    return prev;
  };

  const ensureSetContent = (setId: string): Promise<void> => {
    const set =
      Object.values(mcqSets).flat().find((s) => s.id === setId) ??
      Object.values(readingSets).flat().find((s) => s.id === setId) ??
      Object.values(listeningSets).flat().find((s) => s.id === setId);
    if (!set || isSetContentLoaded(set)) return Promise.resolve();
    const pending = contentLoadsRef.current.get(setId);
    if (pending) return pending;

    const load = (async () => {
      const result = await loadPracticeSetContent(setId);
      if (!result) throw new Error(t("auth.login.sessionExpired"));
      const items: unknown[] = Array.isArray(result.content) ? result.content : [];
      const meta = {
        count: items.length,
        updatedAt: new Date(result.updatedAt).getTime(),
      };
      const loaded = <T extends MCQSet | ReadingSet | ListeningSet>(s: T): T => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { contentLoaded, ...rest } = s;
        return { ...rest, ...meta } as T;
      };
      if (result.type === "mcq") {
        setMcqSets((prev) => fillContent(prev, setId, meta.updatedAt, (s) => ({ ...loaded(s), mcqs: items as MCQ[] })));
      } else if (result.type === "reading") {
        setReadingSets((prev) => fillContent(prev, setId, meta.updatedAt, (s) => ({ ...loaded(s), passages: items as ReadingPassage[] })));
      } else {
        setListeningSets((prev) => fillContent(prev, setId, meta.updatedAt, (s) => ({ ...loaded(s), questions: items as ListeningQuestion[] })));
      }
    })();

    const tracked = load.finally(() => {
      contentLoadsRef.current.delete(setId);
      setLoadingSetIds((prev) => {
        const next = new Set(prev);
        next.delete(setId);
        return next;
      });
    });
    contentLoadsRef.current.set(setId, tracked);
    setLoadingSetIds((prev) => new Set(prev).add(setId));
    return tracked;
  };

  const createSubject = async (name: string) => {
    assertWritable();
    const dbSub = track(await createDbSubject(name));
    const newSubject: Subject = {
      id: dbSub.id,
      name: dbSub.name,
      isFavorite: false,
      createdAt: new Date(dbSub.createdAt).getTime(),
      mcqCount: 0,
    };
    setSubjects(prev => [...prev, newSubject]);
    setMcqSets(prev => ({ ...prev, [dbSub.id]: [] }));
    setReadingSets(prev => ({ ...prev, [dbSub.id]: [] }));
    setListeningSets(prev => ({ ...prev, [dbSub.id]: [] }));
    return dbSub.id;
  };

  const renameSubject = async (id: string, newName: string) => {
    assertWritable();
    track(await renameDbSubject(id, newName));
    setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, name: newName } : s)));
  };

  const deleteSubject = async (id: string) => {
    assertWritable();
    track(await deleteDbSubject(id));
    setSubjects((prev) => prev.filter((s) => s.id !== id));

    const without = <T,>(prev: Record<string, T>) => {
      const next = { ...prev };
      delete next[id];
      return next;
    };
    setMcqSets(without);
    setReadingSets(without);
    setListeningSets(without);

    setActiveSubjectId((prev) => (prev === id ? null : prev));
  };

  const toggleFavorite = async (id: string) => {
    assertWritable();
    const subject = subjects.find(s => s.id === id);
    if (!subject) return;
    
    const nextFavorite = !subject.isFavorite;
    track(await toggleDbFavoriteSubject(id, nextFavorite));
    setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, isFavorite: nextFavorite } : s)));
  };

  const createMcqSet = async (subjectId: string, name: string, initialMcqs: MCQ[] = []) => {
    assertWritable();
    const dbSet = track(await savePracticeSet(subjectId, name, 'mcq', initialMcqs));
    const newSet: MCQSet = {
      id: dbSet.id,
      subjectId,
      name,
      createdAt: new Date(dbSet.createdAt).getTime(),
      updatedAt: new Date(dbSet.updatedAt).getTime(),
      // The server's copy: it gives any question without an id a stable one.
      mcqs: savedContent(dbSet.content, initialMcqs)
    };
    
    setMcqSets(prev => ({
      ...prev,
      [subjectId]: [...(prev[subjectId] || []), newSet]
    }));
    return dbSet.id;
  };

  const updateMcqSet = async (subjectId: string, setId: string, rawMcqs: MCQ[]) => {
    assertWritable();
    const set = mcqSets[subjectId]?.find(s => s.id === setId);
    if (!set) throw new Error(t("subjects.fileNotFound"));

    const saved = track(await updatePracticeSet(setId, set.name, rawMcqs, "mcq"));
    const mcqs = savedContent(contentOf(saved), rawMcqs);
    const changes = { mcqs, ...savedMeta(saved, mcqs) };
    setMcqSets(prev => ({
      ...prev,
      [subjectId]: (prev[subjectId] || []).map(s =>
        s.id === setId ? { ...s, ...changes } : s
      )
    }));
    updateSubjectMcqCount(subjectId, {
      [subjectId]: (mcqSets[subjectId] || []).map(s => (s.id === setId ? { ...s, ...changes } : s)),
    });
  };

  const renameMcqSet = async (subjectId: string, setId: string, newName: string) => {
    assertWritable();
    const set = mcqSets[subjectId]?.find(s => s.id === setId);
    if (!set) return;
    
    // Rename only: don't re-send the file's content.
    const renamed = track(await updatePracticeSet(setId, newName));
    const renamedAt = new Date(renamed.updatedAt).getTime();
    setMcqSets(prev => ({
      ...prev,
      [subjectId]: (prev[subjectId] || []).map(s =>
        s.id === setId ? { ...s, name: newName, updatedAt: renamedAt } : s
      )
    }));
  };

  const deleteMcqSet = async (subjectId: string, setId: string) => {
    assertWritable();
    track(await deletePracticeSet(setId));
    setMcqSets(prev => ({
      ...prev,
      [subjectId]: (prev[subjectId] || []).filter(set => set.id !== setId)
    }));
    updateSubjectMcqCount(subjectId, {
      [subjectId]: (mcqSets[subjectId] || []).filter(set => set.id !== setId),
    });
    setActiveMcqSetId(prev => (prev === setId ? null : prev));
  };

  const getMcqSet = (subjectId: string | null, setId: string | null) => {
    if (!subjectId || !setId) return null;
    return (mcqSets[subjectId] || []).find(s => s.id === setId) || null;
  };

  const createReadingSet = async (subjectId: string, name: string, initialPassages: ReadingPassage[] = []) => {
    assertWritable();
    const dbSet = track(await savePracticeSet(subjectId, name, 'reading', initialPassages));
    const newSet: ReadingSet = {
      id: dbSet.id,
      subjectId,
      name,
      createdAt: new Date(dbSet.createdAt).getTime(),
      updatedAt: new Date(dbSet.updatedAt).getTime(),
      passages: savedContent(dbSet.content, initialPassages)
    };
    setReadingSets(prev => ({
      ...prev,
      [subjectId]: [...(prev[subjectId] || []), newSet]
    }));
    return dbSet.id;
  };

  const updateReadingSet = async (subjectId: string, setId: string, rawPassages: ReadingPassage[]) => {
    assertWritable();
    const set = readingSets[subjectId]?.find(s => s.id === setId);
    if (!set) throw new Error(t("subjects.fileNotFound"));

    const saved = track(await updatePracticeSet(setId, set.name, rawPassages, "reading"));
    const passages = savedContent(contentOf(saved), rawPassages);
    const changes = { passages, ...savedMeta(saved, passages) };
    setReadingSets(prev => ({
      ...prev,
      [subjectId]: (prev[subjectId] || []).map(s => 
        s.id === setId ? { ...s, ...changes } : s
      )
    }));
  };

  const renameReadingSet = async (subjectId: string, setId: string, newName: string) => {
    assertWritable();
    const set = readingSets[subjectId]?.find(s => s.id === setId);
    if (!set) return;
    
    // Rename only: don't re-send the file's content.
    const renamed = track(await updatePracticeSet(setId, newName));
    const renamedAt = new Date(renamed.updatedAt).getTime();
    setReadingSets(prev => ({
      ...prev,
      [subjectId]: (prev[subjectId] || []).map(s => 
        s.id === setId ? { ...s, name: newName, updatedAt: renamedAt } : s
      )
    }));
  };

  const deleteReadingSet = async (subjectId: string, setId: string) => {
    assertWritable();
    track(await deletePracticeSet(setId));
    setReadingSets(prev => ({
      ...prev,
      [subjectId]: (prev[subjectId] || []).filter(set => set.id !== setId)
    }));
    setActiveReadingSetId(prev => (prev === setId ? null : prev));
  };

  const getReadingSet = (subjectId: string | null, setId: string | null) => {
    if (!subjectId || !setId) return null;
    return (readingSets[subjectId] || []).find(s => s.id === setId) || null;
  };

  const createListeningSet = async (subjectId: string, name: string, rawQuestions: ListeningQuestion[] = []) => {
    assertWritable();
    // Upload new images to Storage; any that can't be uploaded stay inline.
    const { content: initialQuestions } = await hostInlineImages(rawQuestions);
    const dbSet = track(await savePracticeSet(subjectId, name, 'listening', initialQuestions));
    const newSet: ListeningSet = {
      id: dbSet.id,
      subjectId,
      name,
      createdAt: new Date(dbSet.createdAt).getTime(),
      updatedAt: new Date(dbSet.updatedAt).getTime(),
      questions: savedContent(dbSet.content, initialQuestions)
    };
    setListeningSets(prev => ({
      ...prev,
      [subjectId]: [...(prev[subjectId] || []), newSet]
    }));
    return dbSet.id;
  };

  const updateListeningSet = async (subjectId: string, setId: string, rawQuestions: ListeningQuestion[]) => {
    assertWritable();
    const set = listeningSets[subjectId]?.find(s => s.id === setId);
    if (!set) throw new Error(t("subjects.fileNotFound"));

    // Upload new images to Storage; any that can't be uploaded stay inline.
    const { content: hosted } = await hostInlineImages(rawQuestions);
    const saved = track(await updatePracticeSet(setId, set.name, hosted, "listening"));
    const questions = savedContent(contentOf(saved), hosted);
    const changes = { questions, ...savedMeta(saved, questions) };
    setListeningSets(prev => ({
      ...prev,
      [subjectId]: (prev[subjectId] || []).map(s => 
        s.id === setId ? { ...s, ...changes } : s
      )
    }));
    return questions;
  };

  const renameListeningSet = async (subjectId: string, setId: string, newName: string) => {
    assertWritable();
    const set = listeningSets[subjectId]?.find(s => s.id === setId);
    if (!set) return;
    
    // Rename only: don't re-send the file's content (can be several MB of images).
    const renamed = track(await updatePracticeSet(setId, newName));
    const renamedAt = new Date(renamed.updatedAt).getTime();
    setListeningSets(prev => ({
      ...prev,
      [subjectId]: (prev[subjectId] || []).map(s => 
        s.id === setId ? { ...s, name: newName, updatedAt: renamedAt } : s
      )
    }));
  };

  const deleteListeningSet = async (subjectId: string, setId: string) => {
    assertWritable();
    track(await deletePracticeSet(setId));
    setListeningSets(prev => ({
      ...prev,
      [subjectId]: (prev[subjectId] || []).filter(set => set.id !== setId)
    }));
    setActiveListeningSetId(prev => (prev === setId ? null : prev));
  };

  const getListeningSet = (subjectId: string | null, setId: string | null) => {
    if (!subjectId || !setId) return null;
    return (listeningSets[subjectId] || []).find(s => s.id === setId) || null;
  };

  const getMcqsForSubject = (subjectId: string | null) => {
    if (!subjectId) return [];
    return (mcqSets[subjectId] || []).flatMap(set => set.mcqs);
  };

  const getReadingPassagesForSubject = (subjectId: string | null) => {
    if (!subjectId) return [];
    return (readingSets[subjectId] || []).flatMap(set => set.passages);
  };

  // Choosing a file starts loading its content right away, in parallel with the
  // navigation to the page that shows it. Stable functions, like the setters they wrap.
  const ensureSetContentRef = useRef(ensureSetContent);
  useEffect(() => {
    ensureSetContentRef.current = ensureSetContent;
  });
  const loadInBackground = (id: string | null) => {
    if (id) ensureSetContentRef.current(id).catch(() => {
      // The page that shows the file retries and reports the failure.
    });
  };
  const selectMcqSet = useCallback((id: string | null) => {
    setActiveMcqSetId(id);
    loadInBackground(id);
  }, []);
  const selectReadingSet = useCallback((id: string | null) => {
    setActiveReadingSetId(id);
    loadInBackground(id);
  }, []);
  const selectListeningSet = useCallback((id: string | null) => {
    setActiveListeningSetId(id);
    loadInBackground(id);
  }, []);

  // Consumers re-render only when the data or selection changes. The functions
  // only read these values (plus stable setters and refs), so the ones from the
  // render where the values last changed behave identically.
  const contextValue = useMemo<SubjectContextType>(
    () => ({
        subjects,
        activeSubjectId,
        activeMcqSetId,
        activeReadingSetId,
        activeListeningSetId,
        mcqSets,
        readingSets,
        listeningSets,
        isSelectionReady,
        setActiveSubject: setActiveSubjectId,
        setActiveMcqSet: selectMcqSet,
        setActiveReadingSet: selectReadingSet,
        setActiveListeningSet: selectListeningSet,
        createSubject,
        renameSubject,
        deleteSubject,
        toggleFavorite,
        createMcqSet,
        updateMcqSet,
        renameMcqSet,
        deleteMcqSet,
        getMcqSet,
        createReadingSet,
        updateReadingSet,
        renameReadingSet,
        deleteReadingSet,
        getReadingSet,
        createListeningSet,
        updateListeningSet,
        renameListeningSet,
        deleteListeningSet,
        getListeningSet,
        getMcqsForSubject,
        getReadingPassagesForSubject,
        ensureSetContent,
        loadingSetIds,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [subjects, activeSubjectId, activeMcqSetId, activeReadingSetId, activeListeningSetId, mcqSets, readingSets, listeningSets, isSelectionReady, loadingSetIds]
  );

  return (
    <SubjectContext.Provider value={contextValue}>
      {children}
    </SubjectContext.Provider>
  );
}

export function useSubjects() {
  const context = useContext(SubjectContext);
  if (!context) {
    throw new Error("useSubjects must be used within SubjectProvider");
  }
  return context;
}
