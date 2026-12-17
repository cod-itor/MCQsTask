import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getSessionUser } from "@/lib/supabase/get-user"
import { getT } from "@/lib/i18n/server"
import { FileLibrary } from "@/components/sets/file-library"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t("filesPage.title") }
}

/** "My files": manage the active subject's files (the dashboard is for practising). */
export default async function LibraryPage() {
  // Shared with the layout through React.cache, so this costs nothing extra.
  if (!(await getSessionUser())) redirect("/login")
  return (
    <div className="min-h-screen pt-24 md:pt-20">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 md:py-10">
        <FileLibrary />
      </div>
    </div>
  )
}
