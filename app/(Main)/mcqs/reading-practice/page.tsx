"use client"

import ReadingPractice from "@/components/pages/reading-practice"
import { useRouter } from "next/navigation"
import { useDarkMode } from "@/lib/dark-mode-context"
import { useRememberOfflineSet } from "@/lib/offline/use-remember-set"

export default function ReadingPracticePage() {
  // Keep a copy of the open set for offline practice.
  useRememberOfflineSet("reading");
  const router = useRouter()
  const { darkMode } = useDarkMode()

  const handleBack = () => {
    router.push("/mcqs")
  }

  const handleOpenMobileSidebar = () => {
    // Mobile sidebar is handled by parent layout
  }

  return (
    <ReadingPractice
      onBack={handleBack}
      darkMode={darkMode}
      onOpenMobileSidebar={handleOpenMobileSidebar}
    />
  )
}
