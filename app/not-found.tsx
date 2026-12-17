import type { Metadata } from "next"
import { NotFoundView } from "@/components/not-found-view"

export const metadata: Metadata = { title: "Page not found" }

// Stays static: the visible text is translated in the client component.
export default function NotFound() {
  return <NotFoundView />
}
