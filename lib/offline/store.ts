/**
 * Copies of recently opened sets, kept in IndexedDB so they can be practised
 * offline (see app/offline). Browser only.
 *
 * Privacy: the copies belong to one account. They are removed on log out, and
 * when a different account signs in on this device (ensureOfflineOwner).
 */

export type OfflineSetKind = "mcq" | "reading" | "listening"

export interface OfflineSet {
  /** The practice set's id. */
  id: string
  kind: OfflineSetKind
  subjectId: string
  subjectName: string
  name: string
  /** MCQ[] | ReadingPassage[] | ListeningQuestion[] */
  items: unknown[]
  openedAt: number
}

export type OfflineSetSummary = Omit<OfflineSet, "items"> & { count: number }

const DB_NAME = "fastimq-offline"
const DB_VERSION = 1
const SETS = "sets"
const META = "meta"
/** Keep only the most recently opened sets (listening sets can hold large images). */
export const MAX_OFFLINE_SETS = 12

let dbPromise: Promise<IDBDatabase> | null = null
/** Saves wait for the owner check, so a new account's first save isn't wiped by it. */
let ownerReady: Promise<void> = Promise.resolve()

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB unavailable"))
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(SETS)) db.createObjectStore(SETS, { keyPath: "id" })
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META)
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
      req.onblocked = () => reject(new Error("IndexedDB blocked"))
    }).catch((err) => {
      dbPromise = null
      throw err
    })
  }
  return dbPromise
}

function promisify<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

async function allSets(): Promise<OfflineSet[]> {
  const db = await openDb()
  const tx = db.transaction(SETS, "readonly")
  return promisify(tx.objectStore(SETS).getAll() as IDBRequest<OfflineSet[]>)
}

/** Saves (or refreshes) a copy of a set and drops the oldest beyond the limit. */
export async function saveOfflineSet(set: OfflineSet): Promise<void> {
  try {
    await ownerReady
    const db = await openDb()
    const existing = await allSets()
    const others = existing.filter((s) => s.id !== set.id).sort((a, b) => b.openedAt - a.openedAt)
    const evict = others.slice(MAX_OFFLINE_SETS - 1)
    const tx = db.transaction(SETS, "readwrite")
    const store = tx.objectStore(SETS)
    store.put(set)
    evict.forEach((s) => store.delete(s.id))
    await done(tx)
  } catch {
    // Storage full or blocked: offline copies are a convenience, never an error.
  }
}

/** Saved sets, most recently opened first (without their questions). */
export async function listOfflineSets(): Promise<OfflineSetSummary[]> {
  const sets = await allSets()
  return sets
    .sort((a, b) => b.openedAt - a.openedAt)
    .map(({ items, ...rest }) => ({ ...rest, count: Array.isArray(items) ? items.length : 0 }))
}

export async function getOfflineSet(id: string): Promise<OfflineSet | null> {
  const db = await openDb()
  const tx = db.transaction(SETS, "readonly")
  return (await promisify(tx.objectStore(SETS).get(id) as IDBRequest<OfflineSet | undefined>)) ?? null
}

/** Removes every saved copy (log out). */
export async function clearOfflineSets(): Promise<void> {
  try {
    const db = await openDb()
    const tx = db.transaction([SETS, META], "readwrite")
    tx.objectStore(SETS).clear()
    tx.objectStore(META).delete("owner")
    await done(tx)
  } catch {
    // Nothing stored, or storage blocked.
  }
}

/** Removes another account's copies when a different user signs in on this device. */
export function ensureOfflineOwner(userId: string): Promise<void> {
  ownerReady = checkOwner(userId)
  return ownerReady
}

async function checkOwner(userId: string): Promise<void> {
  try {
    const db = await openDb()
    const read = db.transaction(META, "readonly")
    const owner = await promisify(read.objectStore(META).get("owner") as IDBRequest<string | undefined>)
    if (owner === userId) return
    const tx = db.transaction([SETS, META], "readwrite")
    tx.objectStore(SETS).clear()
    tx.objectStore(META).put(userId, "owner")
    await done(tx)
  } catch {
    // Storage blocked: nothing is saved either.
  }
}

/**
 * True when the browser holds a Supabase session cookie ("sb-<project>-auth-token",
 * possibly split into .0/.1 chunks). @supabase/ssr sets it readable by scripts and
 * removes it on sign-out, so its absence means nobody is signed in on this browser.
 */
export function hasSessionCookie(): boolean {
  if (typeof document === "undefined") return false
  return document.cookie
    .split(";")
    .some((c) => /^\s*sb-[^=]+-auth-token(\.\d+)?=./.test(c))
}
