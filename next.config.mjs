/** @type {import('next').NextConfig} */
const nextConfig = {
  // A new value per build: the service worker is registered as /sw.js?v=<this>, so
  // each deploy installs a fresh worker and the app can offer "New version available".
  env: {
    NEXT_PUBLIC_APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || String(Date.now()),
  },
  typescript: {
    // Type errors must fail the build so they can't reach production.
    ignoreBuildErrors: false,
  },
  images: {
    unoptimized: true,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '5mb',
    },
    // Client router cache: a page rendered in the last 30 s is reused for back/forward
    // and revisits instead of asking the server again (the default is 0 s for dynamic
    // pages). The study pages read the client's own state, which is always current;
    // Progress and Review refresh themselves in the background when reused
    // (lib/refresh-on-revisit.tsx). Fully prefetched pages keep the default 5 minutes.
    staleTimes: {
      dynamic: 30,
    },
  },
  // Send "/" straight to the landing page, before any rendering or auth work.
  async redirects() {
    return [{ source: '/', destination: '/home', permanent: false }]
  },
}

export default nextConfig
