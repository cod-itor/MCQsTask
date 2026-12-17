"use client"

import { useEffect } from "react"

/**
 * Progressive enhancement for the landing page (renders nothing):
 * - scroll-reveal fallback for browsers without CSS scroll-driven animations
 * - pauses the hero's background animation while the hero is off screen
 */
export function LandingEffects() {
  useEffect(() => {
    const root = document.documentElement
    const observers: IntersectionObserver[] = []

    const supportsScrollTimeline = typeof CSS !== "undefined" && CSS.supports("animation-timeline: view()")
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches

    if (!supportsScrollTimeline && !reduceMotion && "IntersectionObserver" in window) {
      root.classList.add("reveal-js")
      const revealObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible")
              revealObserver.unobserve(entry.target)
            }
          }
        },
        { rootMargin: "0px 0px -8% 0px" }
      )
      document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el))
      observers.push(revealObserver)
    }

    const hero = document.querySelector("[data-hero]")
    if (hero && "IntersectionObserver" in window) {
      const heroObserver = new IntersectionObserver(([entry]) => {
        hero.classList.toggle("is-offscreen", !entry.isIntersecting)
      })
      heroObserver.observe(hero)
      observers.push(heroObserver)
    }

    return () => {
      observers.forEach((observer) => observer.disconnect())
      root.classList.remove("reveal-js")
    }
  }, [])

  return null
}
