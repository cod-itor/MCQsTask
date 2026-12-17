/*
 * fastiMQ service worker (hand-written, no build step).
 *
 * Caching rules: conservative on purpose. A stale or wrong cache must never show
 * one user's data to another, or break signing in and out.
 *
 *  - Cache-first: hashed build files (/_next/static/…: never change once built),
 *    the app icons, the manifest and fonts.
 *  - Network-first for page navigations, WITHOUT storing the pages (they contain
 *    the signed-in user's data). When the network fails, the offline page is shown;
 *    it lists the sets kept in IndexedDB by the app.
 *  - Never touched (straight to the network): anything not GET, other origins,
 *    /auth/*, /api/*, server actions and React Server Component requests, Next
 *    image optimisation, and every other response.
 *
 * The page registers /sw.js?v=<build id>. A new build changes the URL, so the
 * browser installs the new worker and waits; the app then offers
 * "New version available – Reload", which sends SKIP_WAITING.
 */

const VERSION = new URL(self.location.href).searchParams.get("v") || "dev"
const SHELL_CACHE = `fastimq-shell-${VERSION}`
const STATIC_CACHE = "fastimq-static-v1"
const OFFLINE_URL = "/offline"
const MAX_STATIC_ENTRIES = 300

const PRECACHE = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/apple-icon.png",
]

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE)
      // The offline page and its own scripts/styles, so it works with no network.
      const res = await fetch(OFFLINE_URL, { cache: "reload", credentials: "same-origin" })
      if (!res.ok || res.redirected) throw new Error("offline page unavailable")
      await shell.put(OFFLINE_URL, res.clone())
      const html = await res.text()
      const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])]
      const statics = await caches.open(STATIC_CACHE)
      await Promise.all(
        assets.map((url) =>
          statics.match(url).then((hit) => hit || statics.add(url).catch(() => undefined))
        )
      )
      await Promise.all(
        PRECACHE.filter((url) => url !== OFFLINE_URL).map((url) => shell.add(url).catch(() => undefined))
      )
    })()
  )
  // The first install takes over straight away; later versions wait for the user.
  if (!self.registration.active) self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => key.startsWith("fastimq-shell-") && key !== SHELL_CACHE)
          .map((key) => caches.delete(key))
      )
      await self.clients.claim()
    })()
  )
})

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting()
})

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/icon.svg" ||
    url.pathname === "/apple-icon.png" ||
    url.pathname === "/manifest.webmanifest" ||
    /\.(?:woff2?|ttf|otf)$/.test(url.pathname)
  )
}

async function trimStatic() {
  const cache = await caches.open(STATIC_CACHE)
  const keys = await cache.keys()
  const extra = keys.length - MAX_STATIC_ENTRIES
  for (let i = 0; i < extra; i++) await cache.delete(keys[i])
}

async function cacheFirst(request) {
  const cached = await caches.match(request)
  if (cached) return cached
  const response = await fetch(request)
  // Only complete, same-origin, non-redirected successes.
  if (response.ok && response.status === 200 && response.type === "basic" && !response.redirected) {
    const cache = await caches.open(STATIC_CACHE)
    await cache.put(request, response.clone())
    trimStatic()
  }
  return response
}

async function networkFirstNavigation(request) {
  try {
    // Pages are never stored: they carry the signed-in user's data.
    return await fetch(request)
  } catch (error) {
    const shell = await caches.open(SHELL_CACHE)
    const offline = await shell.match(OFFLINE_URL)
    if (offline) return offline
    throw error
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET") return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith("/auth/") || url.pathname.startsWith("/api/")) return
  if (url.pathname.startsWith("/_next/image") || url.pathname.startsWith("/_next/data")) return
  // Server actions and RSC requests (client-side navigation data).
  if (request.headers.has("Next-Action") || request.headers.has("RSC") || url.searchParams.has("_rsc")) return

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request))
    return
  }

  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request))
  }
  // Everything else: the browser's normal network handling.
})
