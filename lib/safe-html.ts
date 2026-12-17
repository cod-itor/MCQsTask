import DOMPurify from "dompurify"

/**
 * Formatting that question content may use (the "How to import" examples use
 * b, i, br, sub and sup). Anything else — scripts, event handlers, iframes,
 * forms, javascript: links — is removed.
 */
export const SAFE_HTML_TAGS = [
  "b", "strong", "i", "em", "u", "s", "strike", "del", "ins", "mark", "small",
  "sub", "sup", "br", "hr", "p", "div", "span", "blockquote", "pre", "code",
  "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6",
  "table", "thead", "tbody", "tfoot", "tr", "th", "td", "a", "img",
]

// No `class`: the site's own CSS classes (e.g. "fixed inset-0") could turn content
// into a full-page overlay. `style` is kept for colours and emphasis only (see below).
export const SAFE_HTML_ATTRIBUTES = [
  "style", "title", "href", "target", "rel", "src", "alt", "width", "height", "colspan", "rowspan",
]

/** CSS properties content may set inline. Layout/positioning (position, z-index, size, margins…) is dropped. */
const SAFE_STYLE_PROPERTIES = new Set([
  "color", "background-color", "font-weight", "font-style", "text-decoration",
  "text-decoration-line", "text-align", "vertical-align",
])

/** Keeps only safe colour/emphasis declarations from an inline style. */
export function filterInlineStyle(style: string): string {
  return style
    .split(";")
    .map((part) => {
      const index = part.indexOf(":")
      if (index === -1) return null
      const property = part.slice(0, index).trim().toLowerCase()
      const value = part.slice(index + 1).trim()
      if (!SAFE_STYLE_PROPERTIES.has(property) || !value) return null
      // No functions (url(), expression(), var()…), escapes or !important tricks.
      if (/[()\\<>]|!important/i.test(value)) return null
      return `${property}: ${value}`
    })
    .filter(Boolean)
    .join("; ")
}

let hooksAdded = false

function addHooks() {
  if (hooksAdded) return
  hooksAdded = true
  DOMPurify.addHook("uponSanitizeAttribute", (_node, data) => {
    if (data.attrName === "style") {
      const filtered = filterInlineStyle(data.attrValue)
      if (filtered) data.attrValue = filtered
      else data.keepAttr = false
    }
  })
  // Links open safely in a new tab.
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A" && node.hasAttribute("href")) {
      node.setAttribute("target", "_blank")
      node.setAttribute("rel", "noopener noreferrer")
    }
  })
}

/**
 * Sanitizes user-provided HTML for display. Browser-only: on the server (where
 * there is no DOM to sanitize with) it returns an empty string rather than
 * unsanitized HTML.
 */
export function sanitizeHtml(html: string | null | undefined): string {
  if (!html) return ""
  if (typeof window === "undefined" || !DOMPurify.isSupported) return ""
  addHooks()
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: SAFE_HTML_TAGS,
    ALLOWED_ATTR: SAFE_HTML_ATTRIBUTES,
    // Only web links, mail links and data: images.
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|data:image\/(?:png|jpe?g|gif|webp);base64,|#|\/(?!\/))/i,
  })
}

/** Removes all markup, e.g. before reading text aloud. */
export function htmlToPlainText(html: string | null | undefined): string {
  if (!html) return ""
  if (typeof window === "undefined") return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
  const doc = new DOMParser().parseFromString(html, "text/html")
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim()
}
