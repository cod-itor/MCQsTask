import { cache } from 'react'
import { createClient } from './server'

/**
 * The signed-in user for the current request, checked with Supabase Auth (a network
 * call). Use it for anything that changes data. Wrapped in React.cache: one Auth call
 * per request at most.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
})

/** What reads need to know about the signed-in user. */
export interface SessionUser {
  id: string
  email?: string
  user_metadata: { username?: string; [key: string]: unknown }
}

/**
 * The signed-in user for read-only work (rendering pages, loading data).
 *
 * Uses getClaims(): with the project's asymmetric JWT signing keys the session token's
 * signature is checked locally against the cached public keys, so there's no network
 * call. With the legacy shared secret it falls back to a getUser() call by itself.
 * A token stays valid until it expires (up to an hour) even if the session was revoked
 * elsewhere, so changes keep using getCurrentUser().
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (error || !claims?.sub) return null
  return {
    id: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : undefined,
    user_metadata: (claims.user_metadata as SessionUser['user_metadata'] | undefined) ?? {},
  }
})
