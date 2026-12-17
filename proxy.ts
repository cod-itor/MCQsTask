import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

export async function proxy(request: NextRequest) {
  return await updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - _vercel (Vercel Analytics script and endpoints)
     * - favicon.ico (favicon file)
     * - sw.js and manifest.webmanifest (PWA files: public, and must never redirect)
     * Feel free to modify this pattern to include more paths.
     */
    '/((?!_next/static|_next/image|_vercel|favicon.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
