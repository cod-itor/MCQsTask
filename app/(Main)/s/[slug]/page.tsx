import type { Metadata } from "next"
import { getSharedPreview } from "@/lib/share/queries"
import { getSessionUser } from "@/lib/supabase/get-user"
import { getT } from "@/lib/i18n/server"
import { SharedSetView, LinkUnavailable } from "@/components/share/shared-set-view"

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const [preview, t] = await Promise.all([getSharedPreview(slug), getT()])
  return {
    title: preview ? preview.title : t("share.unavailable.title"),
    // Shared links are private-ish: keep them out of search engines.
    robots: { index: false, follow: false },
  }
}

// Public route (readable while signed out): see lib/supabase/middleware.ts.
export default async function SharedSetPage({ params }: Props) {
  const { slug } = await params
  const [preview, user] = await Promise.all([getSharedPreview(slug), getSessionUser()])
  if (!preview) return <LinkUnavailable />
  return <SharedSetView slug={slug} preview={preview} isLoggedIn={!!user} />
}
