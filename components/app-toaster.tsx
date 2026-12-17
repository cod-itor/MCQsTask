"use client"

import { useEffect, useState } from "react"
import { Toaster, toast } from "sonner"

/** Success and info toasts go away after 4 s; errors stay longer so they can be read. */
const DEFAULT_DURATION = 4000
const ERROR_DURATION = 8000

// Every toast.error() in the app gets the longer duration unless it sets its own.
const baseError = toast.error
if (!(baseError as { __long?: boolean }).__long) {
  const longError: typeof toast.error = (message, data) => baseError(message, { duration: ERROR_DURATION, ...data })
  ;(longError as { __long?: boolean }).__long = true
  toast.error = longError
}

/**
 * Bars pinned to the top of the screen that a toast must not cover: the site navbar,
 * the editors' top bar (with Save) and any fixed or sticky top bar (e.g. the exam timer).
 */
const TOP_BARS = ".app-navbar, [data-toast-anchor], .sticky.top-0, .fixed.top-0"

/**
 * Where the visible top bars end, in px from the top of the viewport. Bars stacked
 * under each other (the editor's bar, then its item toolbar) all count.
 */
function topBarsBottom() {
  const maxBar = window.innerHeight * 0.4
  const bars = [...document.querySelectorAll<HTMLElement>(TOP_BARS)]
    // Only bars that are pinned at this screen size (e.g. not a "lg:static" one).
    .filter((el) => el.hasAttribute("data-toast-anchor") || /^(sticky|fixed)$/.test(getComputedStyle(el).position))
    .map((el) => el.getBoundingClientRect())
    // On screen, not hidden, and a bar rather than a whole panel.
    .filter((r) => r.height > 0 && r.height <= maxBar && r.bottom > 0)
    .sort((a, b) => a.top - b.top)
  let bottom = 0
  for (const r of bars) {
    if (r.top > bottom + 1) break // not touching the bars above it
    bottom = Math.max(bottom, r.bottom)
  }
  return Math.round(bottom)
}

/**
 * App-wide toasts.
 * - Phones: top centre, sliding down just below whatever bar is at the top (navbar,
 *   editor bar, exam bar) or the safe-area inset, so they never cover the sticky
 *   bottom bars or the primary buttons there. Swipe up or sideways to dismiss.
 * - Desktop: top right, below the navbar (or the editor's bar).
 * - At most 3 visible; follows the app's light/dark mode; sonner turns off its
 *   motion for prefers-reduced-motion.
 */
export function AppToaster() {
  const [isDark, setIsDark] = useState(false)
  const [top, setTop] = useState(96)

  useEffect(() => {
    const root = document.documentElement
    const updateTheme = () => setIsDark(root.classList.contains("dark"))
    updateTheme()

    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setTop(topBarsBottom()))
    }
    measure()
    // The navbar slides away on scroll and is hidden in exam mode and in the editors.
    // Capture: scrolling inside a panel (the editors) counts too. Clicks and key presses
    // (what usually triggers a toast) re-measure, e.g. after the editor shows its toolbar.
    document.addEventListener("scroll", measure, { passive: true, capture: true })
    document.addEventListener("click", measure, { capture: true })
    document.addEventListener("keydown", measure, { capture: true })
    window.addEventListener("resize", measure)
    const navbarMoved = (e: Event) => {
      if ((e.target as Element | null)?.closest?.(".app-navbar")) measure()
    }
    document.addEventListener("transitionend", navbarMoved)
    const observer = new MutationObserver(() => {
      updateTheme()
      measure()
    })
    observer.observe(root, { attributes: true, attributeFilter: ["class"] })
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"], childList: true })

    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener("scroll", measure, { capture: true })
      document.removeEventListener("click", measure, { capture: true })
      document.removeEventListener("keydown", measure, { capture: true })
      window.removeEventListener("resize", measure)
      document.removeEventListener("transitionend", navbarMoved)
      observer.disconnect()
    }
  }, [])

  // 8 px under the bars, and never above the safe-area inset (notch).
  const offsetTop = `max(${top + 8}px, calc(env(safe-area-inset-top) + 8px))`

  return (
    <Toaster
      position="top-right"
      theme={isDark ? "dark" : "light"}
      richColors
      closeButton
      visibleToasts={3}
      duration={DEFAULT_DURATION}
      swipeDirections={["top", "left", "right"]}
      offset={{ top: offsetTop, right: 16 }}
      // Below 600 px sonner puts toasts full width at the top (top centre).
      mobileOffset={{ top: offsetTop, left: 12, right: 12 }}
    />
  )
}
