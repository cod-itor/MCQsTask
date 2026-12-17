"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"

// Render ids this tab has already shown.
const shown = new Set<string>()

/**
 * For server-rendered pages whose data changes elsewhere (progress, review). The
 * router reuses a page it rendered recently (experimental.staleTimes) for instant
 * back/forward and revisits; when that happens this fetches a fresh copy in the
 * background, so new attempts or reviews are never hidden.
 *
 * `renderId` must be new on every server render (e.g. crypto.randomUUID()).
 */
export function RefreshOnRevisit({ renderId }: { renderId: string }) {
  const router = useRouter()
  const handled = useRef(false)
  useEffect(() => {
    // Effects can run twice for one mount in development: only the first counts.
    if (handled.current) return
    handled.current = true
    if (shown.has(renderId)) router.refresh()
    else shown.add(renderId)
  }, [renderId, router])
  return null
}
