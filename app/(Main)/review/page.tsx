import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getReviewQueue } from "@/lib/actions/review"
import { getT } from "@/lib/i18n/server"
import { RefreshOnRevisit } from "@/lib/refresh-on-revisit"
import { ReviewSession } from "@/components/review/review-session"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t("review.title") }
}

export default async function ReviewPage() {
  const cards = await getReviewQueue()
  if (!cards) redirect("/login")
  // A new queue (after "Check for more") starts a fresh session.
  return (
    <>
      <RefreshOnRevisit renderId={crypto.randomUUID()} />
      <ReviewSession key={cards.map((c) => c.itemId).join(",")} cards={cards} />
    </>
  )
}
