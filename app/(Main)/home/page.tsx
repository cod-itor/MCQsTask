import { Landing } from "@/components/landing/landing"
import { getSessionUser } from "@/lib/supabase/get-user"

// Server-rendered landing page: no client animation library is loaded here.
export default async function HomePage() {
  // Shared with the layout through React.cache (no extra auth request).
  const user = await getSessionUser()
  return <Landing isLoggedIn={!!user} />
}
