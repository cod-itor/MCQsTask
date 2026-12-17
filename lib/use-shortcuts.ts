"use client"

import { useEffect, useLayoutEffect, useRef } from "react"

/**
 * Single-key shortcuts for a page (desktop keyboards): ignored while typing in a
 * field, with a modifier held, or while a dialog or menu is open.
 */
export function useShortcuts(map: Record<string, (e: KeyboardEvent) => void>) {
  const ref = useRef(map)
  useLayoutEffect(() => {
    ref.current = map
  })
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || e.repeat) return
      const target = e.target instanceof Element ? e.target : null
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return
      const action = ref.current[e.key] ?? ref.current[e.key.toLowerCase()]
      if (!action) return
      e.preventDefault()
      action(e)
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [])
}
