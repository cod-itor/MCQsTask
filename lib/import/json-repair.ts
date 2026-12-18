// Reads JSON the way people and chat AIs actually paste it: inside ``` fences, with
// chatter before and after, smart quotes, trailing commas, single quotes, unquoted keys,
// or wrapped in an object ({ "questions": [...] }). Never throws.

export interface JsonReadResult {
  /** The items found (always an array), or null when the text isn't JSON. */
  items: unknown[] | null
  /** True when the JSON needed fixing before it could be read. */
  repaired: boolean
}

/** Keys under which a wrapper object may keep its list. */
const LIST_KEYS = [
  "questions",
  "mcqs",
  "mcq",
  "items",
  "data",
  "quiz",
  "cards",
  "flashcards",
  "words",
  "vocabulary",
  "passages",
  "readings",
  "results",
  "terms",
  "cards",
  "entries",
]

/** True when the text looks like it is meant to be JSON (a fence tagged json, or starts with [ / {). */
export function looksLikeJson(text: string): boolean {
  if (/```\s*json/i.test(text)) return true
  const first = text.search(/\S/)
  if (first < 0) return false
  const c = text[first]
  if (c === "[" || c === "{") return true
  // Chatter first, then a JSON block on its own line.
  return /\n\s*[[{]\s*\n?\s*["'{[“]/.test(text)
}

/** The candidate JSON text: a fenced block if present, else from the first [ or { to its last partner. */
function extractCandidate(text: string): string | null {
  const fence = text.match(/```[ \t]*(?:json|javascript|js)?[ \t]*\n([\s\S]*?)```/i)
  if (fence && /[[{]/.test(fence[1])) return fence[1].trim()
  const start = text.search(/[[{]/)
  if (start < 0) return null
  const open = text[start]
  const close = open === "[" ? "]" : "}"
  const end = text.lastIndexOf(close)
  if (end <= start) return text.slice(start) // cut off; let the repairs try
  return text.slice(start, end + 1)
}

/** Rewrites 'single-quoted' strings as "double-quoted" ones, outside double-quoted strings. */
function fixSingleQuotes(s: string): string {
  let out = ""
  let i = 0
  while (i < s.length) {
    const c = s[i]
    if (c === '"') {
      // Copy a double-quoted string as is.
      let j = i + 1
      while (j < s.length && s[j] !== '"') j += s[j] === "\\" ? 2 : 1
      out += s.slice(i, j + 1)
      i = j + 1
    } else if (c === "'") {
      let j = i + 1
      let value = ""
      while (j < s.length && s[j] !== "'") {
        if (s[j] === "\\" && j + 1 < s.length) {
          value += s[j + 1]
          j += 2
        } else {
          value += s[j]
          j++
        }
      }
      out += JSON.stringify(value)
      i = j + 1
    } else {
      out += c
      i++
    }
  }
  return out
}

/** Repairs tried in order, each on top of the previous one. */
const REPAIRS: ((s: string) => string)[] = [
  // Smart double quotes used as delimiters.
  (s) => s.replace(/[“”„‟″]/g, '"'),
  // Trailing commas before ] or }.
  (s) => s.replace(/,\s*([\]}])/g, "$1"),
  // Smart single quotes, then 'single-quoted' strings.
  (s) => fixSingleQuotes(s.replace(/[‘’‚‛]/g, "'")),
  // Unquoted keys: { q: "..." } → { "q": "..." }
  (s) => s.replace(/([{,]\s*)([A-Za-z_][\w]*)\s*:/g, '$1"$2":'),
  // Line and block comments.
  (s) => s.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""),
  // Raw line breaks inside strings.
  (s) => s.replace(/"((?:[^"\\]|\\.)*)"/g, (m, inner: string) => (inner.includes("\n") ? `"${inner.replace(/\n/g, "\\n")}"` : m)),
  // Trailing commas again (the steps above can expose new ones).
  (s) => s.replace(/,\s*([\]}])/g, "$1"),
]

function tryParse(s: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(s) }
  } catch {
    return { ok: false }
  }
}

/** Turns whatever was parsed into a list of items (looking up to three wrappers deep). */
function toItems(value: unknown, depth = 0): unknown[] | null {
  if (Array.isArray(value)) {
    // [[...]] → [...]
    if (value.length === 1 && Array.isArray(value[0])) return value[0]
    return value
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>
    for (const key of LIST_KEYS) {
      const found = Object.keys(obj).find((k) => k.toLowerCase() === key)
      if (found && Array.isArray(obj[found])) return obj[found] as unknown[]
    }
    // { "data": { "questions": [...] } }, { "form": { "items": [...] } }
    if (depth < 3) {
      const nested = Object.values(obj).filter((v) => v && typeof v === "object" && !Array.isArray(v))
      for (const v of nested) {
        const inner = toItems(v, depth + 1)
        if (inner && inner.length > 0 && inner !== null && !(inner.length === 1 && inner[0] === v)) return inner
      }
    }
    // Any single array property: { "Chapter 1": [...] }
    const arrays = Object.values(obj).filter(Array.isArray)
    if (arrays.length === 1) return arrays[0] as unknown[]
    // One item on its own.
    return [obj]
  }
  return null
}

/** Reads JSON from a messy paste. `items` is null when it can't be read as JSON. */
export function readJson(text: string): JsonReadResult {
  const candidate = extractCandidate(text ?? "")
  if (!candidate) return { items: null, repaired: false }

  const direct = tryParse(candidate)
  if (direct.ok) return { items: toItems(direct.value), repaired: false }

  let s = candidate
  for (const repair of REPAIRS) {
    s = repair(s)
    const r = tryParse(s)
    if (r.ok) return { items: toItems(r.value), repaired: true }
  }

  // A reply cut off mid-list: keep the complete objects ("[{...}, {...}, {..." → first two).
  if (s.trimStart().startsWith("[")) {
    const lastClose = s.lastIndexOf("}")
    if (lastClose > 0) {
      const r = tryParse(s.slice(0, lastClose + 1).replace(/,\s*$/, "") + "]")
      if (r.ok) return { items: toItems(r.value), repaired: true }
    }
  }
  return { items: null, repaired: false }
}
