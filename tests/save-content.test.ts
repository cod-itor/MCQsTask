import { describe, expect, it } from "vitest"
import { parseContent } from "@/lib/content-validation"
import { idOrNew } from "@/lib/question-ids"
import { validateMCQs } from "@/lib/mcq-validation"
import { validateListeningQuestions } from "@/lib/listening-validation"

describe("M8: saving legacy content", () => {
  it("turns numeric question text into text instead of rejecting it", () => {
    const result = parseContent("mcq", [{ id: "a", q: 15, opts: ["1", "2"], answer: 0, extra: true }])
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data[0]).toEqual({ id: "a", q: "15", opts: ["1", "2"], answer: 0, extra: true })
    const words = parseContent("listening", [{ q: 7 }])
    expect(words.ok && words.data[0]).toEqual({ q: "7" })
  })

  it("explains which item is wrong", () => {
    const result = parseContent("mcq", [{ q: "ok", opts: [], answer: 0 }, { q: "no options", answer: 0 }])
    expect(result).toEqual({ ok: false, error: "Question 2: missing or invalid options." })
    expect(parseContent("reading", { not: "a list" })).toMatchObject({ ok: false })
  })

  it("lets unknown legacy types through as any array", () => {
    expect(parseContent("legacy", [1, 2]).ok).toBe(true)
  })
})

describe("M4: question ids survive a re-import", () => {
  it("keeps an item's own id and never borrows one", () => {
    expect(idOrNew("keep-me")).toBe("keep-me")
    const a = idOrNew(undefined)
    const b = idOrNew("  ")
    expect(a).toMatch(/^[0-9a-f-]{36}$/)
    expect(b).not.toBe(a)
    expect(idOrNew(5)).not.toBe("5")
  })

  it("MCQ import keeps ids from the file", () => {
    const result = validateMCQs([
      { id: "q-1", q: "Q1", opts: ["a", "b"], answer: 0 },
      { q: "Q2", opts: ["a", "b"], answer: 1 },
    ])
    expect(result.isValid).toBe(true)
    expect(result.mcqs?.[0].id).toBe("q-1")
    expect(result.mcqs?.[1].id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it("listening import keeps ids from the file", () => {
    const result = validateListeningQuestions([{ id: "w-1", q: "word" }, { q: "other" }])
    expect(result.isValid).toBe(true)
    expect(result.questions?.[0].id).toBe("w-1")
    expect(result.questions?.[1].id).not.toBe("w-1")
  })
})

describe("M8: refusal messages follow the user's language", () => {
  it("uses the given translator", async () => {
    const { createTranslator } = await import("@/lib/i18n/translate")
    const km = parseContent("mcq", [{ q: "x", answer: 0 }], createTranslator("km"))
    expect(km).toEqual({ ok: false, error: "សំណួរ 1៖ ជម្រើស បាត់ ឬមិនត្រឹមត្រូវ។" })
  })
})
