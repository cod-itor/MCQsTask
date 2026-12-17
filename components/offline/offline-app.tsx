"use client"

import { useEffect, useMemo, useState } from "react"
import { BookOpen, FileText, Headphones, RefreshCw, WifiOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Logo } from "@/components/brand/logo"
import PracticeTest from "@/components/pages/practice-test"
import ReadingPractice from "@/components/pages/reading-practice"
import ListeningPractice from "@/components/pages/listening-practice"
import { SubjectProvider, useSubjects } from "@/lib/subject-context"
import { DarkModeProvider, useDarkMode } from "@/lib/dark-mode-context"
import { useI18n } from "@/lib/i18n/client"
import { LOCALE_INTL } from "@/lib/i18n/config"
import { useIsOffline } from "@/components/pwa/offline-banner"
import {
  clearOfflineSets,
  getOfflineSet,
  hasSessionCookie,
  listOfflineSets,
  type OfflineSet,
  type OfflineSetKind,
  type OfflineSetSummary,
} from "@/lib/offline/store"

const KIND_ICON: Record<OfflineSetKind, typeof FileText> = {
  mcq: FileText,
  reading: BookOpen,
  listening: Headphones,
}

/**
 * The offline page: lists the sets saved on this device and runs the normal
 * practice screens on a local copy. Nothing here is saved to the server.
 * Rendered only after mount (the list lives in IndexedDB, and the language comes
 * from the cookie), so the server HTML is just a quiet placeholder.
 */
export function OfflineApp() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return <div className="min-h-dvh bg-background" aria-busy="true" />
  return (
    <DarkModeProvider>
      <OfflineContent />
    </DarkModeProvider>
  )
}

function OfflineContent() {
  const [open, setOpen] = useState<OfflineSet | null>(null)
  if (open) return <OfflinePractice set={open} onBack={() => setOpen(null)} />
  return <SavedSetList onOpen={setOpen} />
}

function SavedSetList({ onOpen }: { onOpen: (set: OfflineSet) => void }) {
  const { t, locale } = useI18n()
  const offline = useIsOffline()
  const [sets, setSets] = useState<OfflineSetSummary[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    // /offline is public: with no session on this browser (signed out, e.g. a shared
    // device), the saved copies are removed instead of shown. A signed-in user who
    // is offline keeps the session cookie, so their sets stay available.
    const ready = hasSessionCookie() ? Promise.resolve() : clearOfflineSets()
    ready
      .then(() => listOfflineSets())
      .then(setSets)
      .catch(() => setFailed(true))
  }, [])

  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(LOCALE_INTL[locale], { dateStyle: "medium", timeStyle: "short" }),
    [locale]
  )

  const kindLabel: Record<OfflineSetKind, string> = {
    mcq: t("offline.kindMcq"),
    reading: t("offline.kindReading"),
    listening: t("offline.kindListening"),
  }

  const openSet = async (id: string) => {
    const set = await getOfflineSet(id).catch(() => null)
    if (set) onOpen(set)
  }

  return (
    <div className="min-h-dvh bg-background px-4 py-8 text-foreground sm:py-12">
      <div className="mx-auto w-full max-w-2xl">
        <Logo markClassName="size-9" />

        <div className="mt-8 space-y-2">
          <div className="inline-flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <WifiOff className="size-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-balance">
            {offline ? t("offline.title") : t("offline.savedSets")}
          </h1>
          <p className="text-pretty text-muted-foreground">{t("offline.description")}</p>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {offline ? (
            <Button variant="outline" className="h-11" onClick={() => window.location.reload()}>
              <RefreshCw aria-hidden="true" />
              {t("offline.tryAgain")}
            </Button>
          ) : (
            <Button asChild className="h-11">
              <a href="/mcqs">{t("offline.goOnline")}</a>
            </Button>
          )}
        </div>

        <section className="mt-8" aria-labelledby="saved-sets-heading">
          <h2 id="saved-sets-heading" className="mb-3 text-sm font-medium text-muted-foreground">
            {t("offline.savedSets")}
          </h2>

          {failed ? (
            <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">{t("offline.storageUnavailable")}</p>
          ) : sets === null ? (
            <div className="h-24 animate-pulse rounded-xl bg-muted" aria-busy="true" />
          ) : sets.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card p-6 text-center">
              <p className="font-medium">{t("offline.noSets")}</p>
              <p className="mt-1 text-sm text-pretty text-muted-foreground">{t("offline.noSetsHint")}</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {sets.map((set) => {
                const Icon = KIND_ICON[set.kind]
                return (
                  <li key={set.id}>
                    <button
                      type="button"
                      onClick={() => void openSet(set.id)}
                      className="flex w-full items-center gap-3 rounded-xl border bg-card p-4 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{set.name}</span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {set.subjectName} · {kindLabel[set.kind]} · {t("offline.questions", { count: set.count })}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t("offline.openedAt", { date: dateFormat.format(set.openedAt) })}
                        </span>
                      </span>
                      <span className="hidden shrink-0 text-sm font-medium text-primary sm:inline">
                        {t("offline.practise")}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="mt-4 text-xs text-pretty text-muted-foreground">{t("offline.syncNote")}</p>
        </section>
      </div>
    </div>
  )
}

/** One saved set, shown with the app's own practice screen on a local copy. */
function OfflinePractice({ set, onBack }: { set: OfflineSet; onBack: () => void }) {
  // The same shape the server sends, so the practice screens work unchanged.
  const [dbSubjects] = useState(() => [
    {
      id: set.subjectId,
      name: set.subjectName,
      isFavorite: false,
      createdAt: set.openedAt,
      practiceSets: [
        { id: set.id, type: set.kind, title: set.name, createdAt: set.openedAt, content: set.items },
      ],
    },
  ])
  return (
    // Read-only: a stale local copy must never overwrite the server version.
    <SubjectProvider initialDbSubjects={dbSubjects} readOnly>
      <SelectSavedSet set={set} />
      <OfflinePracticeScreen kind={set.kind} onBack={onBack} />
    </SubjectProvider>
  )
}

function SelectSavedSet({ set }: { set: OfflineSet }) {
  const { isSelectionReady, setActiveSubject, setActiveMcqSet, setActiveReadingSet, setActiveListeningSet } =
    useSubjects()
  // After the provider has restored its saved selection, so ours wins.
  useEffect(() => {
    if (!isSelectionReady) return
    setActiveSubject(set.subjectId)
    if (set.kind === "mcq") setActiveMcqSet(set.id)
    else if (set.kind === "reading") setActiveReadingSet(set.id)
    else setActiveListeningSet(set.id)
  }, [isSelectionReady, set, setActiveSubject, setActiveMcqSet, setActiveReadingSet, setActiveListeningSet])
  return null
}

function OfflinePracticeScreen({ kind, onBack }: { kind: OfflineSetKind; onBack: () => void }) {
  const { darkMode } = useDarkMode()
  if (kind === "mcq") return <PracticeTest onBack={onBack} darkMode={darkMode} readOnly />
  if (kind === "reading") return <ReadingPractice onBack={onBack} darkMode={darkMode} />
  return <ListeningPractice onBack={onBack} darkMode={darkMode} />
}
