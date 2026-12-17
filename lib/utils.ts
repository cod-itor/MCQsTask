import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Shortens a user-entered name for messages, e.g. toasts: "Very long subject na…". */
export function truncateName(name: string, max = 40): string {
  const trimmed = name.trim()
  return trimmed.length > max ? `${trimmed.slice(0, max - 1).trimEnd()}…` : trimmed
}

// Fields that hold images or links. Their text must never be rewritten.
const RAW_STRING_KEYS = new Set(['imageUrl', 'originalImageUrl', 'image'])

// "/n" or "/t" counts as an AI formatting mistake only when it is followed by the
// start of new text (capital letter, digit, space, bullet, another slash or the end),
// e.g. "studies/nAnalytic". This leaves "yes/no", "/news/" and similar text alone.
const SLASH_ESCAPE = /\/([nt])(?=$|[\sA-Z0-9\-*•(\["'/])/g

function sanitizeString(value: string): string {
  // Leave data URLs (base64 images) and web links untouched.
  if (/^(data:|https?:\/\/)/i.test(value.trim())) return value
  return value
    .replace(SLASH_ESCAPE, (_, ch: string) => (ch === 'n' ? '\n' : '\t'))
    // Literal backslash escapes ("\\n" in the JSON source) become real characters.
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
}

// Recursively sanitizes strings in an object/array to replace AI-generated formatting
// errors like "/n" or literal "\\n" with actual newlines.
export function sanitizeParsedJSON(obj: any): any {
  if (typeof obj === 'string') {
    return sanitizeString(obj)
  }
  if (Array.isArray(obj)) {
    return obj.map(sanitizeParsedJSON)
  }
  if (obj !== null && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj).map(([k, v]) => [
        k,
        RAW_STRING_KEYS.has(k) && typeof v === 'string' ? v : sanitizeParsedJSON(v),
      ])
    )
  }
  return obj
}
