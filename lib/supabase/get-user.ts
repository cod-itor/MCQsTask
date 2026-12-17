import { cache } from 'react'
import { createClient } from './server'

/**
 * The signed-in user for the current request. Wrapped in React.cache so the
 * layout and getSubjects() share one Supabase Auth call per request.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
})
