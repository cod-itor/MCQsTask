"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import Results from "@/components/pages/results"
import { useT } from "@/lib/i18n/client"
import { Button } from "@/components/ui/button"
import type { ExamState } from "@/lib/types"
import { useDarkMode } from "@/lib/dark-mode-context"

export default function ResultsPage() {
  const t = useT()
  const router = useRouter()
  const [examState, setExamState] = useState<ExamState | null>(null)
  // "loading" until sessionStorage has been read; "missing" when there are no results.
  const [status, setStatus] = useState<"loading" | "ready" | "missing">("loading")
  const { darkMode } = useDarkMode()

  useEffect(() => {
    try {
      const savedState = sessionStorage.getItem("examState")
      const parsed = savedState ? JSON.parse(savedState) : null
      if (parsed && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
        setExamState(parsed)
        setStatus("ready")
        return
      }
    } catch {
      // Corrupted or unreadable results: treat as missing.
    }
    setStatus("missing")
  }, [])

  const handleRestart = () => {
    sessionStorage.removeItem("examState")
    router.push("/mcqs")
  }

  if (status === "missing") {
    return (
      <div
        className={`flex items-center justify-center min-h-screen p-4 ${
          darkMode ? "bg-slate-900" : "bg-blue-50"
        }`}
      >
        <div className="text-center max-w-sm">
          <p className={`text-xl font-semibold mb-2 ${darkMode ? "text-slate-200" : "text-gray-800"}`}>
            {t("examSetup.noResultsTitle")}
          </p>
          <p className={`mb-6 ${darkMode ? "text-slate-400" : "text-gray-600"}`}>
            {t("examSetup.noResultsHint")}
          </p>
          <Button asChild variant="outline" className={darkMode ? "bg-slate-800 text-white" : ""}>
            <Link href="/mcqs">{t("examSetup.backToDashboard")}</Link>
          </Button>
        </div>
      </div>
    )
  }

  if (!examState) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className={darkMode ? "text-slate-300" : "text-gray-600"}>{t("examSetup.loadingResults")}</p>
      </div>
    )
  }

  return <Results state={examState} onRestart={handleRestart} darkMode={darkMode} onOpenMobileSidebar={() => {}} />
}
