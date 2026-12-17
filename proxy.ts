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
     * - static files by extension (images, icons, fonts, media, robots.txt, source maps):
     *   they never need the session, so the proxy doesn't run for them at all
     *
     * Prefetches are not skipped on purpose: a prefetched page is shown later without
     * asking the server again, so it must already carry the sign-in redirects.
     */
    '/((?!_next/static|_next/image|_vercel|favicon.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?|ttf|otf|txt|xml|map|mp3|mp4|wav|webm)$).*)',
  ],
}
