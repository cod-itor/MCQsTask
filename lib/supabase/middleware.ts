import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { LOCALES, LOCALE_COOKIE, STATIC_LOCALIZED_PATHS, toLocale } from '@/lib/i18n/config'

/** "/login" (or "/login/…") when the path is a page prerendered once per language. */
function staticLocalizedPath(pathname: string) {
  return STATIC_LOCALIZED_PATHS.find((p) => pathname === p || pathname.startsWith(`${p}/`))
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refreshes an expired session (writing the new cookies) and verifies the token.
  // With asymmetric JWT signing keys this is a local signature check against the
  // cached public keys, not a call to Supabase Auth on every request; with the legacy
  // shared secret getClaims() falls back to a getUser() call by itself.
  const { data } = await supabase.auth.getClaims()
  const user = data?.claims?.sub ? data.claims : null

  // Protect all routes except the public ones: landing, about, sign-in/up and
  // the email confirmation flow.
  const { pathname } = request.nextUrl

  // The per-language copies (/en/login, /km/login…) are internal: send visitors to
  // the real URL.
  const prefixed = pathname.match(/^\/([a-z]{2})(\/.*)$/)
  if (prefixed && (LOCALES as readonly string[]).includes(prefixed[1]) && staticLocalizedPath(prefixed[2])) {
    const url = request.nextUrl.clone()
    url.pathname = prefixed[2]
    return NextResponse.redirect(url)
  }

  const isPublicPage = pathname === '/' ||
                       pathname === '/home' ||
                       pathname === '/about' ||
                       pathname.startsWith('/login') ||
                       pathname.startsWith('/register') ||
                       pathname.startsWith('/verify-email') ||
                       pathname.startsWith('/forgot-password') ||
                       pathname === '/offline' ||
                       pathname.startsWith('/s/') ||
                       pathname.startsWith('/auth/');

  // Setting a new password needs the session from the reset link (or code). Without
  // one the link has expired or was already used: offer a new one, not the sign-in page.
  if (!user && pathname.startsWith('/reset-password')) {
    const url = request.nextUrl.clone()
    url.pathname = '/forgot-password'
    url.search = '?reason=expired'
    return NextResponse.redirect(url)
  }

  if (!user && !isPublicPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  // Signed-in users don't need the sign-in, sign-up, "check your email" or "forgot
  // password" screens. (/auth/confirm stays reachable: it may sign the user in from an
  // email link, and /reset-password is for signed-in users: the reset link signs in.)
  const isSignedOutOnlyPage =
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/verify-email') ||
    pathname.startsWith('/forgot-password')
  if (user && isSignedOutOnlyPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/mcqs'
    url.search = ''
    return NextResponse.redirect(url)
  }

  // Signed-in users go straight to their dashboard: the landing and About pages are
  // for visitors. The query string is kept so welcome messages (?verified=1) still show.
  if (user && (pathname === '/' || pathname === '/home' || pathname === '/about')) {
    const url = request.nextUrl.clone()
    url.pathname = '/mcqs'
    return NextResponse.redirect(url)
  }

  // Static sign-in pages: serve the copy in the visitor's language. The URL stays the
  // same; only the page that answers it changes.
  if (staticLocalizedPath(pathname)) {
    const locale = toLocale(request.cookies.get(LOCALE_COOKIE)?.value)
    const url = request.nextUrl.clone()
    url.pathname = `/${locale}${pathname}`
    const rewrite = NextResponse.rewrite(url, { request })
    supabaseResponse.cookies.getAll().forEach((cookie) => rewrite.cookies.set(cookie))
    return rewrite
  }

  return supabaseResponse
}
