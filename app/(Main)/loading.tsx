import { PageSkeleton } from "@/components/page-skeleton"

// Instant feedback on a click: shown while the next page's server work runs, and
// prefetched with links so it appears without a round trip.
export default function Loading() {
  return <PageSkeleton />
}
