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

export const SAFE_HTML_ATTRIBUTES = [
  "class", "style", "title", "href", "target", "rel", "src", "alt", "width", "height", "colspan", "rowspan",
]

let hooksAdded = false

function addHooks() {
  if (hooksAdded) return
  hooksAdded = true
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
