// OpenDocument text (.odt, from LibreOffice or Google Docs "Download as .odt") → text.
// Same approach as Word: a zip with content.xml; paragraphs become lines, list numbers
// are written back, emphasised paragraphs are marked **line**, legacy Khmer fonts counted.

import { unzipSync, strFromU8 } from "fflate"
import { FontStats, attr, decodeXml, formatListNumber, isAccentColor, isVisibleFill, runsToLine, type Run } from "./runs"

export interface OdtText {
  text: string
  legacyShare: number
  legacyFont?: string
}

interface TextStyle {
  emphasis?: boolean
  font?: string
  parent?: string
}

interface ListLevel {
  format: string
  prefix: string
  suffix: string
  start: number
  bullet: boolean
}

/** Text styles (automatic and named) and list styles, from content.xml and styles.xml. */
function readStyles(xml: string, fontFaces: Map<string, string>, styles: Map<string, TextStyle>, lists: Map<string, Map<number, ListLevel>>) {
  for (const f of xml.matchAll(/<style:font-face\b([^>]*)\/?>/g)) {
    const name = attr(f[1], "style:name")
    const family = attr(f[1], "svg:font-family")?.replace(/^'|'$/g, "")
    if (name) fontFaces.set(name, family ?? name)
  }
  for (const m of xml.matchAll(/<style:style\b([^>]*?)(?:\/>|>([\s\S]*?)<\/style:style>)/g)) {
    const name = attr(m[1], "style:name")
    if (!name) continue
    const props = m[2]?.match(/<style:text-properties\b([^>]*)\/?>/)?.[1] ?? ""
    const weight = attr(props, "fo:font-weight")
    const underline = attr(props, "style:text-underline-style")
    const bg = attr(props, "fo:background-color")
    const color = attr(props, "fo:color")
    const fontName = attr(props, "style:font-name") ?? attr(props, "style:font-name-complex") ?? attr(props, "fo:font-family")
    const emphasis =
      weight === "bold" || Number(weight) >= 600 || (underline !== undefined && underline !== "none") || isVisibleFill(bg) || isAccentColor(color)
    styles.set(name, {
      ...(props ? { emphasis } : {}),
      ...(fontName ? { font: fontFaces.get(fontName) ?? fontName } : {}),
      ...(attr(m[1], "style:parent-style-name") ? { parent: attr(m[1], "style:parent-style-name") } : {}),
    })
  }
  for (const l of xml.matchAll(/<text:list-style\b([^>]*)>([\s\S]*?)<\/text:list-style>/g)) {
    const name = attr(l[1], "style:name")
    if (!name) continue
    const levels = new Map<number, ListLevel>()
    for (const lv of l[2].matchAll(/<text:list-level-style-(number|bullet)\b([^>]*)/g)) {
      const level = Number(attr(lv[2], "text:level") ?? 1)
      levels.set(level, {
        bullet: lv[1] === "bullet",
        format: attr(lv[2], "style:num-format") ?? "",
        prefix: attr(lv[2], "style:num-prefix") ?? "",
        suffix: attr(lv[2], "style:num-suffix") ?? (lv[1] === "number" ? "." : ""),
        start: Number(attr(lv[2], "text:start-value") ?? 1),
      })
    }
    lists.set(name, levels)
  }
}

function resolve(styles: Map<string, TextStyle>, name: string | undefined): TextStyle {
  const out: TextStyle = {}
  let n = name
  for (let i = 0; n && i < 5; i++) {
    const s = styles.get(n)
    if (!s) break
    out.emphasis ??= s.emphasis
    out.font ??= s.font
    n = s.parent
  }
  return out
}

export function odtToText(contentXml: string, stylesXml = ""): OdtText {
  const fontFaces = new Map<string, string>()
  const styles = new Map<string, TextStyle>()
  const lists = new Map<string, Map<number, ListLevel>>()
  readStyles(stylesXml, fontFaces, styles, lists)
  readStyles(contentXml, fontFaces, styles, lists)

  const body = contentXml.match(/<office:text\b[^>]*>([\s\S]*)<\/office:text>/)?.[1] ?? contentXml
  const fonts = new FontStats()
  const lines: string[] = []
  const listStack: { style?: string; counters: number[] }[] = []
  const savedCounters = new Map<string, number[]>()
  let itemStart = false
  let skipDepth = 0
  const spanStack: TextStyle[] = []
  let para: { runs: Run[]; style: TextStyle; prefix: string } | null = null

  const pushText = (t: string) => {
    if (!para || !t) return
    const span = spanStack[spanStack.length - 1] ?? {}
    const emphasis = span.emphasis ?? para.style.emphasis ?? false
    const font = span.font ?? para.style.font
    const run = { text: t, emphasis, font }
    para.runs.push(run)
    fonts.add(run)
  }

  for (const m of body.matchAll(/<(\/?)([\w.-]+:[\w.-]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, closing, tag, attrs, selfClosing, textNode] = m
    if (textNode !== undefined) {
      if (skipDepth === 0) pushText(decodeXml(textNode))
      continue
    }
    // Comments and notes are not part of the questions.
    if (tag === "office:annotation" || tag === "text:note") {
      if (!selfClosing) skipDepth += closing ? -1 : 1
      continue
    }
    if (skipDepth > 0) continue
    switch (tag) {
      case "text:list":
        if (closing) {
          const done = listStack.pop()
          if (done && listStack.length === 0 && done.style) savedCounters.set(done.style, done.counters)
        } else if (!selfClosing) {
          const parentStyle = listStack[listStack.length - 1]?.style
          const style = attr(attrs, "text:style-name") ?? parentStyle
          // A list that continues an earlier one (questions split by other paragraphs) keeps counting.
          const continues = attr(attrs, "text:continue-numbering") === "true" || attr(attrs, "text:continue-list") !== undefined
          const counters = listStack.length === 0 && continues && style ? [...(savedCounters.get(style) ?? [])] : []
          listStack.push({ style, counters })
        }
        break
      case "text:list-item":
        if (!closing) {
          const depth = listStack.length
          const top = listStack[0]
          if (top) {
            const level = lists.get(listStack[depth - 1]?.style ?? top.style ?? "")?.get(depth)
            top.counters[depth - 1] = (top.counters[depth - 1] ?? (level?.start ?? 1) - 1) + 1
            top.counters.length = depth
          }
          itemStart = true
        }
        break
      case "text:p":
      case "text:h":
        if (closing) {
          if (para) {
            const text = para.runs.map((r) => r.text).join("")
            if (text.includes("\n")) lines.push(...`${para.prefix}${text}`.split("\n"))
            else lines.push(runsToLine(para.runs, para.prefix))
          }
          para = null
          spanStack.length = 0
        } else {
          let prefix = ""
          if (itemStart && listStack.length) {
            const depth = listStack.length
            const level = lists.get(listStack[depth - 1].style ?? listStack[0].style ?? "")?.get(depth)
            if (level?.bullet) prefix = "• "
            else if (level && level.format) {
              const n = listStack[0].counters[depth - 1] ?? 1
              prefix = `${level.prefix}${formatListNumber(n, level.format)}${level.suffix} `
            }
            itemStart = false
          }
          para = { runs: [], style: resolve(styles, attr(attrs, "text:style-name")), prefix }
          if (selfClosing) {
            lines.push("")
            para = null
          }
        }
        break
      case "text:span":
        if (closing) spanStack.pop()
        else if (!selfClosing) {
          const own = resolve(styles, attr(attrs, "text:style-name"))
          const outer = spanStack[spanStack.length - 1] ?? {}
          spanStack.push({ emphasis: own.emphasis ?? outer.emphasis, font: own.font ?? outer.font })
        }
        break
      case "text:s":
        pushText(" ".repeat(Number(attr(attrs, "text:c") ?? 1)))
        break
      case "text:tab":
        pushText("\t")
        break
      case "text:line-break":
        pushText("\n")
        break
    }
  }
  return {
    text: lines.map((l) => l.replace(/[ \t]+$/g, "")).join("\n"),
    legacyShare: fonts.share,
    ...(fonts.legacyName ? { legacyFont: fonts.legacyName } : {}),
  }
}

export async function extractOdt(data: ArrayBuffer): Promise<OdtText> {
  const files = unzipSync(new Uint8Array(data), { filter: (f) => f.name === "content.xml" || f.name === "styles.xml" })
  const content = files["content.xml"]
  if (!content) throw new Error("notOdt")
  return odtToText(strFromU8(content), files["styles.xml"] ? strFromU8(files["styles.xml"]) : "")
}
