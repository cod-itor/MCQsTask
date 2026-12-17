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
  },
  // Send "/" straight to the landing page, before any rendering or auth work.
  async redirects() {
    return [{ source: '/', destination: '/home', permanent: false }]
  },
}

export default nextConfig
