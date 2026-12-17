"use client"

import { useEffect, useState } from "react"
import { Toaster } from "sonner"

/**
 * App-wide toasts.
 * - Desktop: top right, below the 80px navbar, so its buttons stay usable.
 * - Phones: bottom centre, clear of the navbar.
 * - Follows the app's light/dark mode (the "dark" class on <html>).
 */
export function AppToaster() {
  const [isPhone, setIsPhone] = useState(false)
  const [isDark, setIsDark] = useState(false)

  useEffect(() => {
    const phone = window.matchMedia("(max-width: 639px)")
    const updatePhone = () => setIsPhone(phone.matches)
    updatePhone()
    phone.addEventListener("change", updatePhone)

    const root = document.documentElement
    const updateTheme = () => setIsDark(root.classList.contains("dark"))
    updateTheme()
    const observer = new MutationObserver(updateTheme)
    observer.observe(root, { attributes: true, attributeFilter: ["class"] })

    return () => {
      phone.removeEventListener("change", updatePhone)
      observer.disconnect()
    }
  }, [])

  return (
    <Toaster
      position={isPhone ? "bottom-center" : "top-right"}
      theme={isDark ? "dark" : "light"}
      richColors
      closeButton
      offset={isPhone ? 16 : { top: 96, right: 16 }}
      mobileOffset={16}
    />
  )
}
