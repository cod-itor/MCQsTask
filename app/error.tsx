"use client"

import { ErrorView } from "@/components/error-view"

// Catches errors in any layout or page below the root layout (e.g. when the
// dashboard data can't be loaded).
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorView error={error} reset={reset} />
}
