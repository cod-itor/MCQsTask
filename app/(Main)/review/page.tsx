import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getReviewQueue } from "@/lib/actions/review"
import { getT } from "@/lib/i18n/server"
import { ReviewSession } from "@/components/review/review-session"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t("review.title") }
}

export default async function ReviewPage() {
  const cards = await getReviewQueue()
  if (!cards) redirect("/login")
  // A new queue (after "Check for more") starts a fresh session.
  return <ReviewSession key={cards.map((c) => c.itemId).join(",")} cards={cards} />
}
