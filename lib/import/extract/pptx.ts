// PowerPoint (.pptx) → text: one question per slide. Slides are read in order from
// ppt/slides/slideN.xml; the title comes first, then the body paragraphs. Body lines
// without option letters get "A) B) C)…" when there are 2–6 of them, and an
// "Answer: …" line in the speaker notes is used too. Emphasised paragraphs (bold,
// underlined, coloured) are marked **line**.

import { unzipSync, strFromU8 } from "fflate"
import { FontStats, attr, decodeXml, isAccentColor, isVisibleFill, runsToLine, type Run } from "./runs"
import { matchOption } from "../text-utils"

export interface PptxText {
  text: string
  slides: number
  legacyShare: number
  legacyFont?: string
}

function paragraphs(shapeXml: string, fonts: FontStats): string[] {
  const out: string[] = []
  for (const p of shapeXml.matchAll(/<a:p>([\s\S]*?)<\/a:p>|<a:p\s[^>]*>([\s\S]*?)<\/a:p>/g)) {
    const body = p[1] ?? p[2] ?? ""
    const runs: Run[] = []
    for (const r of body.matchAll(/<a:r>([\s\S]*?)<\/a:r>|<a:(br)\b[^>]*\/>|<a:fld\b[^>]*>([\s\S]*?)<\/a:fld>/g)) {
      if (r[2]) {
        runs.push({ text: "\n", emphasis: false })
        continue
      }
      const inner = r[1] ?? r[3] ?? ""
      const rPr = inner.match(/<a:rPr\b([^>]*)(?:\/>|>([\s\S]*?)<\/a:rPr>)/)
      const a = rPr?.[1] ?? ""
      const props = rPr?.[2] ?? ""
      const emphasis =
        attr(a, "b") === "1" ||
        (attr(a, "u") !== undefined && attr(a, "u") !== "none") ||
        isAccentColor(props.match(/<a:solidFill>\s*<a:srgbClr\b[^>]*val="([0-9A-Fa-f]{6})"/)?.[1]) ||
        isVisibleFill(props.match(/<a:highlight>\s*<a:srgbClr\b[^>]*val="([0-9A-Fa-f]{6})"/)?.[1])
      const font = props.match(/<a:(?:latin|cs|ea)\b[^>]*typeface="([^"]+)"/)?.[1]
      const text = [...inner.matchAll(/<a:t>([^<]*)<\/a:t>|<a:t\s[^>]*>([^<]*)<\/a:t>/g)].map((t) => decodeXml(t[1] ?? t[2] ?? "")).join("")
      if (!text) continue
      const run = { text, emphasis, font }
      fonts.add(run)
      runs.push(run)
    }
    const plain = runs.map((r) => r.text).join("")
    if (!plain.trim()) continue
    if (plain.includes("\n")) out.push(...plain.split("\n").map((l) => l.trim()).filter(Boolean))
    else out.push(runsToLine(runs).trim())
  }
  return out
}

export function slideToLines(slideXml: string, fonts: FontStats, notesXml = ""): string[] {
  const titles: string[] = []
  const body: string[] = []
  for (const sp of slideXml.matchAll(/<p:sp\b[^>]*>([\s\S]*?)<\/p:sp>/g)) {
    const isTitle = /<p:ph\b[^>]*type="(?:title|ctrTitle)"/.test(sp[1])
    ;(isTitle ? titles : body).push(...paragraphs(sp[1], fonts))
  }
  // Tables on a slide: each cell's paragraphs.
  for (const tc of slideXml.matchAll(/<a:tc\b[^>]*>([\s\S]*?)<\/a:tc>/g)) body.push(...paragraphs(tc[1], fonts))

  const lines = [...titles, ...body].filter((l) => !/^\d+$/.test(l.replace(/\*\*/g, ""))) // slide numbers
  const strip = (l: string) => l.replace(/^\*\*|\*\*$/g, "")
  const answerLine = (l: string) => /^(?:answer|ans|correct|key|ចម្លើយ)\b/i.test(strip(l))
  // The first line is the question; plain body lines become lettered options.
  const optionLines = lines.slice(1).filter((l) => !answerLine(l) && !/^(?:explanation|rationale|note)\s*[:：]/i.test(strip(l)))
  const lettered = optionLines.some((l) => matchOption(strip(l)) !== null)
  if (!lettered && optionLines.length >= 2 && optionLines.length <= 6) {
    let k = 0
    for (let i = 1; i < lines.length; i++) {
      if (optionLines.includes(lines[i])) {
        const bold = lines[i].startsWith("**")
        const t = `${"ABCDEF"[k++]}) ${strip(lines[i])}`
        lines[i] = bold ? `**${t}**` : t
      }
    }
  }
  // An answer in the speaker notes.
  if (notesXml && !lines.some(answerLine)) {
    const notes = paragraphs(notesXml, new FontStats())
    lines.push(...notes.filter((l) => answerLine(l) || /^(?:explanation|rationale)\s*[:：]/i.test(strip(l))))
  }
  return lines
}

export function extractPptx(data: ArrayBuffer): PptxText {
  const files = unzipSync(new Uint8Array(data), {
    filter: (f) => /^ppt\/(?:slides|notesSlides)\/(?:_rels\/)?[^/]+\.xml(?:\.rels)?$/.test(f.name),
  })
  const read = (name: string) => (files[name] ? strFromU8(files[name]) : "")
  const slideNames = Object.keys(files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/g)!.pop()) - Number(b.match(/\d+/g)!.pop()))
  if (slideNames.length === 0) throw new Error("notPptx")
  const fonts = new FontStats()
  const blocks: string[] = []
  for (const name of slideNames) {
    const rels = read(name.replace("slides/", "slides/_rels/") + ".rels")
    const notesTarget = rels.match(/Target="\.\.\/notesSlides\/([^"]+)"/)?.[1]
    const lines = slideToLines(read(name), fonts, notesTarget ? read(`ppt/notesSlides/${notesTarget}`) : "")
    if (lines.length) blocks.push(lines.join("\n"))
  }
  return { text: blocks.join("\n\n"), slides: slideNames.length, legacyShare: fonts.share, ...(fonts.legacyName ? { legacyFont: fonts.legacyName } : {}) }
}
