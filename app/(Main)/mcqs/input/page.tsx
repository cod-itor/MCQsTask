"use client"

import MCQInput from "@/components/pages/mcq-input"
import { useRouter } from "next/navigation"
import { editorReturnPath } from "@/lib/editor-return"
import { useDarkMode } from "@/lib/dark-mode-context"
import { useEffect } from "react"

export default function InputPage() {
  const router = useRouter()
  const { darkMode } = useDarkMode()

  const handleMcqsLoaded = () => {
    router.push("/mcqs")
  }

  // Back to where the editor was opened from (the files page or the dashboard).
  const handleBack = () => {
    router.push(editorReturnPath())
  }

  useEffect(() => {
    if (typeof window !== "undefined" && (window as any).closeDesktopSidebar) {
      (window as any).closeDesktopSidebar();
    }
  }, []);

  return <MCQInput onMcqsLoaded={handleMcqsLoaded} darkMode={darkMode} onBack={handleBack} />
}
