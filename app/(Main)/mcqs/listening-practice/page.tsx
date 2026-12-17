"use client"

import ListeningPractice from "@/components/pages/listening-practice"
import { useRouter } from "next/navigation"
import { useDarkMode } from "@/lib/dark-mode-context"
import { useRememberOfflineSet } from "@/lib/offline/use-remember-set"

export default function ListeningPracticePage() {
  // Keep a copy of the open set for offline practice.
  useRememberOfflineSet("listening");
  const router = useRouter()
  const { darkMode } = useDarkMode()

  const handleBack = () => {
    router.push("/mcqs")
  }

  const handleOpenMobileSidebar = () => {
    if (typeof window !== "undefined" && (window as any).openMobileSidebar) {
      (window as any).openMobileSidebar()
    }
  }

  return (
    <ListeningPractice 
      onBack={handleBack} 
      darkMode={darkMode}
      onOpenMobileSidebar={handleOpenMobileSidebar}
    />
  )
}
