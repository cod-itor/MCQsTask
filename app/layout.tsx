import type React from "react"
import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono, Noto_Sans_Khmer } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import "./globals.css"
import { AppToaster } from "@/components/app-toaster"
import { PwaClient } from "@/components/pwa/pwa-client"
import { LOCALE_COOKIE } from "@/lib/i18n/config"

const _geist = Geist({ subsets: ["latin"] })
// Only used in a few places (timer, JSON editors): don't preload it on every page.
const _geistMono = Geist_Mono({ subsets: ["latin"], preload: false })
// Khmer interface and Khmer content. Not preloaded: its files cover only Khmer
// characters, so English pages never download them.
const _notoKhmer = Noto_Sans_Khmer({ subsets: ["khmer"], preload: false, display: "swap" })

const description =
  "Practice multiple-choice questions, reading and listening, take timed exams and get instant feedback with detailed results."

export const metadata: Metadata = {
  title: {
    default: "fastiMQ – Exam Preparation",
    template: "%s – fastiMQ",
  },
  description,
  applicationName: "fastiMQ",
  icons: {
    icon: [
      { url: "/icon-light-32x32.png", sizes: "32x32", type: "image/png", media: "(prefers-color-scheme: light)" },
      { url: "/icon-dark-32x32.png", sizes: "32x32", type: "image/png", media: "(prefers-color-scheme: dark)" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "fastiMQ",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
  openGraph: {
    title: "fastiMQ – Exam Preparation",
    description,
    siteName: "fastiMQ",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "fastiMQ – Exam Preparation",
    description,
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
}

// Runs before paint: the saved theme, and the interface language for <html lang>
// (Khmer line-height and font rules key off it). Reading the language cookie on
// the server here would make every static page dynamic.
const bootScript = `
(function() {
  try {
    var darkMode = localStorage.getItem('darkMode') === 'true';
    document.documentElement.classList.toggle('dark', darkMode);
  } catch (e) {}
  try {
    var m = document.cookie.match(/(?:^|; )${LOCALE_COOKIE}=(en|km)(?:;|$)/);
    if (m) document.documentElement.lang = m[1];
  } catch (e) {}
})();
`

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className={`font-sans antialiased`}>
        {/* Mounted before the page so it is listening before any page effect shows a
            toast (e.g. the welcome message on first load). */}
        <AppToaster />
        {children}
        {/* Service worker (production only), install prompt, update notice, offline banner. */}
        <PwaClient />
        <Analytics />
      </body>
    </html>
  )
}
