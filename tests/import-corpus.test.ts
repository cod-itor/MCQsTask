import { describe, expect, it } from "vitest"
import { writeFileSync } from "node:fs"
import { extractFile, type ExtractResult } from "@/lib/import/extract"
import { documentChecks } from "@/lib/import/checks"
import { parseParts, type ImportKind, type McqDraft } from "@/lib/import"
import { isAnchoredOption, mixOptionOrder } from "@/lib/shuffle"
import { CORPUS, type CorpusCase } from "./fixtures/import-corpus/cases"
import { makePdf } from "./fixtures/import-corpus/builders"

const loadPdfJs = () => import("pdfjs-dist/legacy/build/pdf.mjs")

interface Outcome {
  ex: ExtractResult
  items: unknown[]
  skipped: number
  checks: string[]
}

async function run(c: CorpusCase): Promise<Outcome> {
  const f = c.file()
  const kind: ImportKind = c.kind ?? "mcq"
  const ex = await extractFile(new File([f.data], f.name, { type: f.type ?? "" }), { importKind: kind, loadPdfJs })
  if (!ex.ok) return { ex, items: [], skipped: 0, checks: [] }
  const parsed = parseParts(kind, [ex.text])
  const checks = documentChecks(kind, parsed.items, [{ text: ex.text, name: f.name, emptyPages: ex.emptyPages, notes: ex.notes }], parsed.skipped)
  return { ex, items: parsed.items, skipped: parsed.skipped.length, checks: checks.map((x) => x.code) }
}

const letters = (items: unknown[]) => (items as McqDraft[]).map((i) => (i.answer === null ? "?" : "ABCDEFGH"[i.answer])).join("")

describe("import corpus", () => {
  for (const c of CORPUS) {
    it(`${c.group}: ${c.title}`, async () => {
      const r = await run(c)
      const e = c.expect
      if (e.reason) {
        expect(r.ex).toMatchObject({ ok: false, reason: e.reason })
        return
      }
      expect(r.ex.ok, JSON.stringify(r.ex).slice(0, 300)).toBe(true)
      if (!r.ex.ok) return
      const items = r.items as McqDraft[]
      if (e.count !== undefined) expect(items.length, r.ex.text.slice(0, 600)).toBe(e.count)
      if (e.answers !== undefined) expect(letters(items), r.ex.text.slice(0, 600)).toBe(e.answers)
      if (e.numbers) expect(items.map((i) => i.number)).toEqual(e.numbers)
      if (e.firstOptions) expect(items[0]?.opts).toEqual(e.firstOptions)
      if (e.explanations !== undefined) expect(items.filter((i) => i.explanation).length).toBe(e.explanations)
      for (const code of e.checks ?? []) expect(r.checks).toContain(code)
      for (const code of e.noChecks ?? []) expect(r.checks).not.toContain(code)
      for (const code of e.notes ?? []) expect(r.ex.notes.map((n) => n.code)).toContain(code)
      for (const code of e.problems ?? []) expect(items.flatMap((i) => i.problems.map((p) => p.code))).toContain(code)
      if (e.skipped !== undefined) expect(r.skipped).toBe(e.skipped)
      for (const s of e.questionContains ?? []) expect(items.map((i) => i.q).join("\n")).toContain(s)
      const all = items.map((i) => [i.q, ...(i.opts ?? []), i.explanation ?? ""].join(" ")).join("\n")
      for (const s of e.nowhere ?? []) expect(all).not.toContain(s)
    })
  }

  it("writes the support matrix when asked", async () => {
    const out = process.env.CORPUS_MATRIX
    if (!out) return
    const rows = ["| Group | Case | Support | Notes |", "|---|---|---|---|"]
    for (const c of CORPUS) {
      const label = { supported: "✅ supported", partly: "🟡 partly", message: "⛔ message" }[c.support]
      rows.push(`| ${c.group} | ${c.title} | ${label} | ${c.remark ?? ""} |`)
    }
    writeFileSync(out, rows.join("\n"))
  })
})

describe("mixing options keeps “All of the above” in place", () => {
  it("recognises anchored options", () => {
    for (const t of ["All of the above", "None of these", "Both A and B", "A and C", "Neither A nor B", "ទាំងអស់ខាងលើ", "All of the following"]) {
      expect(isAnchoredOption(t), t).toBe(true)
    }
    for (const t of ["Paris", "All cells divide", "A balanced diet", "Both parents"]) expect(isAnchoredOption(t), t).toBe(false)
  })

  it("never moves an anchored option", () => {
    const opts = ["Cats", "Dogs", "Birds", "All of the above"]
    for (let k = 0; k < 50; k++) {
      const order = mixOptionOrder(opts)
      expect(order[3]).toBe(3)
      expect([...order].sort()).toEqual([0, 1, 2, 3])
    }
    // Plain options are still mixed.
    const seen = new Set(Array.from({ length: 50 }, () => mixOptionOrder(["a", "b", "c", "d"]).join("")))
    expect(seen.size).toBeGreaterThan(1)
  })
})

describe("size", () => {
  const big = (n: number) =>
    Array.from({ length: n }, (_, i) => `${i + 1}. Question ${i + 1}?\nA. a${i}\nB. b${i}\nC. c${i}\nD. d${i}\nAnswer: ${"ABCD"[i % 4]}\n`).join("\n")

  it("parses 3,000 questions quickly", () => {
    const text = big(3000)
    let best = Infinity
    for (let k = 0; k < 3; k++) {
      const t0 = performance.now()
      const r = parseParts("mcq", [text])
      best = Math.min(best, performance.now() - t0)
      expect(r.items).toHaveLength(3000)
    }
    expect(best).toBeLessThan(600)
  })

  it("reads a 300-page PDF with progress, and stops when cancelled", async () => {
    const pages = Array.from({ length: 300 }, (_, p) => ({ lines: [`${p + 1}. Page question ${p + 1}?`, "A) yes", "B) no", "Answer: A"] }))
    const data = makePdf(pages)
    const seen: number[] = []
    const t0 = performance.now()
    const r = await extractFile(new File([data], "long.pdf"), { loadPdfJs, onProgress: (p) => seen.push(p.page) })
    const ms = performance.now() - t0
    expect(r.ok).toBe(true)
    expect(seen.length).toBe(300)
    if (r.ok) expect(parseParts("mcq", [r.text]).items).toHaveLength(300)
    expect(ms).toBeLessThan(20000)

    const controller = new AbortController()
    const stopped = await extractFile(new File([data], "long.pdf"), {
      loadPdfJs,
      signal: controller.signal,
      onProgress: (p) => {
        if (p.page === 20) controller.abort()
      },
    })
    expect(stopped).toEqual({ ok: false, reason: "cancelled" })
  }, 60000)
})
