import type { MetadataRoute } from "next"

/** Web app manifest (served at /manifest.webmanifest and linked from every page). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "fastiMQ – Exam Preparation",
    short_name: "fastiMQ",
    description:
      "Practice multiple-choice questions, reading and listening, take timed exams and get instant feedback.",
    start_url: "/mcqs",
    scope: "/",
    display: "standalone",
    orientation: "any",
    // Brand: slate-50 page background, blue-600 brand colour.
    background_color: "#f8fafc",
    theme_color: "#2563eb",
    categories: ["education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  }
}
