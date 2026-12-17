"use client"

import { useCallback, useState } from "react"
import { useRouter } from "next/navigation"
import { safeNextPath } from "@/lib/safe-next"

/**
 * Navigation after an auth action has signed the user in. The server actions return
 * `redirectTo` instead of calling redirect(): a thrown redirect surfaces in the form's
 * `await` and would flash "Couldn't reach the server" before the page changes.
 *
 * `redirecting` stays true from then on, so the button keeps its pending state until
 * the next page replaces this one.
 */
export function useAuthRedirect() {
  const router = useRouter()
  const [redirecting, setRedirecting] = useState(false)

  const go = useCallback(
    (to: string | undefined, fallback = "/mcqs") => {
      setRedirecting(true)
      router.replace(safeNextPath(to) ?? fallback)
      // The session cookie is new: re-render server components (navbar, layouts) for it.
      router.refresh()
    },
    [router]
  )

  return { redirecting, go }
}
