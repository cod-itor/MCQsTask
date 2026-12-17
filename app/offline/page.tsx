import type { Metadata } from "next"
import { OfflineApp } from "@/components/offline/offline-app"

// Static and public: the service worker stores this page at install and shows it
// whenever a page can't be loaded. It holds no user data; the saved sets come from
// this browser's IndexedDB after it loads.
export const metadata: Metadata = { title: "Offline" }

export default function OfflinePage() {
  return <OfflineApp />
}
