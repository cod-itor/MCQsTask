// Rich Text Format (.rtf, WordPad / old Word exports) → text. A small tokenizer: groups,
// control words, \'hh bytes in the document's code page and \uN Unicode. Skips font and
// colour tables, pictures, headers/footers and field codes; keeps list numbers (\listtext)
// and marks emphasised paragraphs (bold, underline, highlight, colour) as **line**.

import { FontStats, runsToLine, type Run } from "./runs"

export interface RtfText {
  text: string
  legacyShare: number
  legacyFont?: string
}

/** Destinations whose content isn't document text. */
const SKIP = new Set([
  "fonttbl", "colortbl", "stylesheet", "info", "pict", "object", "header", "headerl", "headerr", "headerf",
  "footer", "footerl", "footerr", "footerf", "fldinst", "themedata", "colorschememapping", "latentstyles",
  "datastore", "xmlnstbl", "listtable", "listoverridetable", "rsidtbl", "generator", "mmathPr", "pgdsctbl",
  "filetbl", "revtbl", "bkmkstart", "bkmkend", "footnote", "annotation", "atnid", "atnauthor", "shppict",
  "nonshppict", "blipuid", "pnseclvl", "wgrffmtfilter", "panose", "falt", "userprops", "docvar",
])

interface State {
  skip: boolean
  bold: boolean
  underline: boolean
  highlight: boolean
  color: boolean
  font: number
  uc: number
}

/** The text of the brace group starting with `opening` (balanced), or "". */
function groupText(rtf: string, opening: string): string {
  const start = rtf.indexOf(opening)
  if (start < 0) return ""
  let depth = 0
  for (let i = start; i < rtf.length; i++) {
    const c = rtf[i]
    if (c === "\\") i++
    else if (c === "{") depth++
    else if (c === "}" && --depth === 0) return rtf.slice(start, i + 1)
  }
  return rtf.slice(start)
}

export function rtfToText(rtf: string): RtfText {
  // Font table: \fN → name.
  const fontNames = new Map<number, string>()
  const table = groupText(rtf, "{\\fonttbl")
  for (const f of table.matchAll(/\\f(\d+)[^;{}]*?(?:\\[a-z]+-?\d* ?)*\s*([^\\;{}]+);/g)) fontNames.set(Number(f[1]), f[2].trim())
  const codePage = Number(rtf.match(/\\ansicpg(\d+)/)?.[1] ?? 1252)
  let decoder: TextDecoder
  try {
    decoder = new TextDecoder(`windows-${codePage}`)
  } catch {
    decoder = new TextDecoder("windows-1252")
  }

  const fonts = new FontStats()
  const lines: string[] = []
  let runs: Run[] = []
  let bytes: number[] = []
  let state: State = { skip: false, bold: false, underline: false, highlight: false, color: false, font: 0, uc: 1 }
  const stack: State[] = []
  let skipChars = 0

  const flushBytes = () => {
    if (!bytes.length) return
    emit(decoder.decode(new Uint8Array(bytes)))
    bytes = []
  }
  const emit = (text: string) => {
    if (state.skip || !text) return
    const run = { text, emphasis: state.bold || state.underline || state.highlight || state.color, font: fontNames.get(state.font) }
    fonts.add(run)
    runs.push(run)
  }
  const endParagraph = () => {
    flushBytes()
    lines.push(runsToLine(runs))
    runs = []
  }

  let i = 0
  let newGroupDestination = false
  while (i < rtf.length) {
    const c = rtf[i]
    if (skipChars > 0 && c !== "{" && c !== "}") {
      // Characters after \uN that stand in for it in old readers.
      if (c === "\\") {
        const m = rtf.slice(i).match(/^\\'[0-9a-f]{2}|^\\[a-z]+-?\d* ?|^\\./i)
        i += m ? m[0].length : 1
      } else i++
      skipChars--
      continue
    }
    if (c === "{") {
      flushBytes()
      stack.push(state)
      state = { ...state }
      newGroupDestination = true
      i++
      continue
    }
    if (c === "}") {
      flushBytes()
      state = stack.pop() ?? state
      i++
      continue
    }
    if (c === "\\") {
      const next = rtf[i + 1]
      if (next === "'") {
        bytes.push(parseInt(rtf.slice(i + 2, i + 4), 16))
        i += 4
        newGroupDestination = false
        continue
      }
      flushBytes()
      if (next === "*") {
        // {\* ...} ignorable destination, unless it's list text we want.
        if (!/^\\\*\\(?:listtext|pntext)/.test(rtf.slice(i, i + 12))) state.skip = true
        i += 2
        continue
      }
      if (!/[a-z]/i.test(next ?? "")) {
        // Control symbols.
        if (next === "~") emit(" ")
        else if (next === "\\" || next === "{" || next === "}") emit(next)
        else if (next === "\n" || next === "\r") endParagraph()
        else if (next === "_") emit("-")
        i += 2
        continue
      }
      const m = rtf.slice(i).match(/^\\([a-z]+)(-?\d+)? ?/i)!
      const word = m[1]
      const param = m[2] !== undefined ? Number(m[2]) : undefined
      i += m[0].length
      if (newGroupDestination && SKIP.has(word)) state.skip = true
      newGroupDestination = false
      switch (word) {
        case "par":
        case "line":
        case "row":
        case "cell":
        case "sect":
        case "page":
          endParagraph()
          break
        case "tab":
          emit("\t")
          break
        case "b":
          state.bold = param !== 0
          break
        case "ul":
        case "uld":
        case "uldb":
        case "ulw":
          state.underline = param !== 0
          break
        case "ulnone":
          state.underline = false
          break
        case "highlight":
          state.highlight = (param ?? 0) !== 0
          break
        case "cf":
          state.color = (param ?? 0) > 1 // 0 = auto, 1 is usually black in the colour table
          break
        case "plain":
          state.bold = state.underline = state.highlight = state.color = false
          break
        case "f":
          state.font = param ?? 0
          break
        case "uc":
          state.uc = param ?? 1
          break
        case "u": {
          const cp = (param ?? 0) < 0 ? (param ?? 0) + 65536 : (param ?? 0)
          emit(String.fromCharCode(cp))
          skipChars = state.uc
          break
        }
        case "emdash":
          emit("—")
          break
        case "endash":
          emit("–")
          break
        case "bullet":
          emit("•")
          break
        case "lquote":
        case "rquote":
          emit("'")
          break
        case "ldblquote":
        case "rdblquote":
          emit('"')
          break
      }
      continue
    }
    if (c === "\r" || c === "\n") {
      i++
      continue
    }
    flushBytes()
    // Plain text up to the next control character.
    const m = rtf.slice(i).match(/^[^\\{}\r\n]+/)!
    emit(m[0])
    newGroupDestination = false
    i += m[0].length
  }
  endParagraph()
  return {
    text: lines.map((l) => l.replace(/[ \t]+$/g, "")).join("\n").replace(/\n{3,}/g, "\n\n"),
    legacyShare: fonts.share,
    ...(fonts.legacyName ? { legacyFont: fonts.legacyName } : {}),
  }
}
