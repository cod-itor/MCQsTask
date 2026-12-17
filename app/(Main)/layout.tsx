import type { Metadata } from "next"
import { SubjectProvider } from "@/lib/subject-context"
import { getSubjects } from "@/lib/actions/db"
import RootLayoutClient from "@/components/root-layout-client"
import { DarkModeProvider } from "@/lib/dark-mode-context"
import { getSessionUser } from "@/lib/supabase/get-user"
import { I18nProvider } from "@/lib/i18n/client"
import { getLocale, getT } from "@/lib/i18n/server"

// These pages are already dynamic (they read the auth cookie), so reading the
// language cookie here costs nothing extra.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return {
    title: { absolute: t("meta.title"), template: "%s – fastiMQ" },
    description: t("meta.description"),
  }
}

export default async function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // Verified from the session token (no Supabase Auth call with asymmetric signing
  // keys), and shared with getSubjects() through React.cache.
  const user = await getSessionUser()
  const isLoggedIn = !!user

  // Extract username from metadata (it's populated on signup)
  const username = user?.user_metadata?.username || user?.email?.split('@')[0] || "User"

  // Taken before reading, so the client can tell how fresh this snapshot is.
  const serverFetchedAt = Date.now()
  // Subjects and set metadata only: each set's content is loaded when it's opened.
  const [locale, subjects] = await Promise.all([getLocale(), getSubjects()])

  return (
    <I18nProvider locale={locale}>
      <SubjectProvider initialDbSubjects={subjects} serverFetchedAt={serverFetchedAt}>
        <DarkModeProvider>
          <RootLayoutClient isLoggedIn={isLoggedIn} username={username} userId={user?.id ?? null}>
            {children}
          </RootLayoutClient>
        </DarkModeProvider>
      </SubjectProvider>
    </I18nProvider>
  )
}
