"use client"

import { useMemo, useSyncExternalStore, type ElementType } from "react"
import { sanitizeHtml } from "@/lib/safe-html"

interface SafeHtmlProps {
  /** User content that may contain formatting such as <b>, <sub> or <br>. */
  html: string | null | undefined
  /** Element to render. Defaults to a span so it can sit inside text. */
  as?: ElementType
  className?: string
}

const noopSubscribe = () => () => {}

/** Renders user content as HTML after removing anything unsafe. */
export function SafeHtml({ html, as: Tag = "span", className }: SafeHtmlProps) {
  // Sanitizing needs the browser's DOM, so server-rendered markup is empty. React
  // doesn't patch innerHTML while hydrating, so render again once on the client.
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false)
  const clean = useMemo(() => (isClient ? sanitizeHtml(html) : ""), [html, isClient])
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: clean }} />
}
