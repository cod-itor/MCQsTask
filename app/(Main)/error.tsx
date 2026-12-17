"use client"

import { ErrorView } from "@/components/error-view"

// Errors inside a page keep the app's navigation around this message.
export default function MainError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView error={error} reset={reset} />
}
