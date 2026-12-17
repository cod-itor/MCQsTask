import type { Metadata } from "next"
import AboutUs from "@/components/pages/about-us"
import { getSessionUser } from "@/lib/supabase/get-user"
import { getT } from "@/lib/i18n/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t("meta.about") }
}

export default async function AboutPage() {
  // Shared with the layout through React.cache (no extra auth request).
  const user = await getSessionUser()
  return <AboutUs isLoggedIn={!!user} />
}
