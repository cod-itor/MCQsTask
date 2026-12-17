"use client"

import { useSyncExternalStore } from "react"

/**
 * Files you opened lately (this browser only), newest first: the dashboard's
 * "Continue where you left off" and "Recent files" come from here.
 */
export type RecentCategory = "mcq" | "reading" | "Audio Flashcard"
export type RecentAction = "practice" | "exam" | "edit"
export interface RecentFile {
  subjectId: string
  category: RecentCategory
  setId: string
  action: RecentAction
  at: number
}

const KEY = "fastimq:recent-files"
const MAX = 12
const listeners = new Set<() => void>()
let cache: { raw: string | null; list: RecentFile[] } = { raw: null, list: [] }

function read(): RecentFile[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return cache.list
  }
  if (raw === cache.raw) return cache.list
  let list: RecentFile[] = []
  try {
    const parsed = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) list = parsed.filter((r) => r && typeof r.setId === "string")
  } catch {
    // Unreadable: start over.
  }
  cache = { raw, list }
  return list
}

/** Remembers that a file was opened (moves it to the front). */
export function recordRecentFile(file: Omit<RecentFile, "at">) {
  const list = [
    { ...file, at: Date.now() },
    ...read().filter((r) => !(r.setId === file.setId && r.category === file.category)),
  ].slice(0, MAX)
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // Storage blocked: nothing to remember.
  }
  listeners.forEach((l) => l())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const EMPTY: RecentFile[] = []

/** The remembered files (empty on the server and before hydration). */
export function useRecentFiles(): RecentFile[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY)
}
