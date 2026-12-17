import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getProgressData } from "@/lib/actions/attempts"
import { getT } from "@/lib/i18n/server"
import { RefreshOnRevisit } from "@/lib/refresh-on-revisit"
import { ProgressView } from "@/components/progress/progress-view"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t("progress.title") }
}

export default async function ProgressPage() {
  const data = await getProgressData()
  if (!data) redirect("/login")
  return (
    <>
      <RefreshOnRevisit renderId={crypto.randomUUID()} />
      <ProgressView attempts={data.attempts} dueCount={data.dueCount} />
    </>
  )
}
