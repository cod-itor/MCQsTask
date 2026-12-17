import { describe, it, expect } from "vitest"
import { validateReadingPassages } from "@/lib/reading-validation"

const strictPassage = {
  header: "H",
  content: "C",
  questions: [{ id: "a", text: "T", answer: "A" }],
}

describe("validateReadingPassages strict", () => {
  it("accepts a full passage", () => {
    const r = validateReadingPassages([strictPassage])
    expect(r.isValid).toBe(true)
    expect(r.passages![0]).toMatchObject({ header: "H", content: "C" })
    expect(r.passages![0].questions[0]).toMatchObject({ id: "a", text: "T", answer: "A" })
  })
  it("rejects non-array / empty", () => {
    expect(validateReadingPassages({} as any).isValid).toBe(false)
    expect(validateReadingPassages([]).isValid).toBe(false)
  })
  it.each([
    ["header", { content: "C", questions: [] }],
    ["content", { header: "H", questions: [] }],
    ["questions", { header: "H", content: "C" }],
  ])("requires %s", (_n, p) => {
    const r = validateReadingPassages([p])
    expect(r.isValid).toBe(false)
    expect(r.errors[0].message).toMatch(/Missing required/)
  })
  it("requires question id, text and answer", () => {
    for (const q of [{ text: "T", answer: "A" }, { id: "1", answer: "A" }, { id: "1", text: "T" }]) {
      const r = validateReadingPassages([{ ...strictPassage, questions: [q] }])
      expect(r.isValid).toBe(false)
      expect(r.errors[0]).toMatchObject({ passageIndex: 0, questionIndex: 0 })
    }
  })
  it("does not accept title / q aliases", () => {
    expect(validateReadingPassages([{ title: "H", content: "C", questions: [] }]).isValid).toBe(false)
    expect(validateReadingPassages([{ ...strictPassage, questions: [{ id: "1", q: "T", answer: "A" }] }]).isValid).toBe(false)
  })
})

describe("validateReadingPassages allowImportAliases", () => {
  const opt = { allowImportAliases: true }
  it("accepts title, q / question and generates ids", () => {
    const r = validateReadingPassages(
      [{ title: "Title", content: "C", questions: [{ q: "one", answer: "A" }, { question: "two", answer: "B" }] }],
      opt
    )
    expect(r.isValid).toBe(true)
    const p = r.passages![0]
    expect(p.header).toBe("Title")
    expect(p).not.toHaveProperty("title")
    expect(p.questions.map((q) => [q.id, q.text])).toEqual([["q1", "one"], ["q2", "two"]])
    expect(p.questions[0]).not.toHaveProperty("q")
  })
  it("keeps ids unique within a passage", () => {
    const r = validateReadingPassages(
      [{ header: "H", content: "C", questions: [
        { id: "x", text: "1", answer: "A" }, { id: "x", text: "2", answer: "A" }, { text: "3", answer: "A" }, { id: "q3", text: "4", answer: "A" },
      ] }],
      opt
    )
    const ids = r.passages![0].questions.map((q) => q.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids[0]).toBe("x")
  })
  it("keeps options, globalOptions and tips", () => {
    const r = validateReadingPassages(
      [{ header: "H", content: "C", globalOptions: ["T", "F"], questions: [
        { text: "t", answer: "T", options: ["T", "F"], easy: "e", keywords: "k", memory: "m" },
      ] }],
      opt
    )
    const p = r.passages![0]
    expect(p.globalOptions).toEqual(["T", "F"])
    expect(p.questions[0]).toMatchObject({ options: ["T", "F"], easy: "e", keywords: "k", memory: "m" })
  })
  it("still requires answer and text", () => {
    expect(validateReadingPassages([{ header: "H", content: "C", questions: [{ text: "t" }] }], opt).isValid).toBe(false)
    expect(validateReadingPassages([{ header: "H", content: "C", questions: [{ answer: "a" }] }], opt).isValid).toBe(false)
  })
})
