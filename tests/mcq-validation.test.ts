import { describe, it, expect } from "vitest"
import { validateMCQs } from "@/lib/mcq-validation"

const base = { q: "Capital of France?", opts: ["Paris", "Rome", "Berlin"], answer: 0 }

describe("validateMCQs", () => {
  it("accepts valid input", () => {
    const r = validateMCQs([{ ...base, explanation: "Because." }])
    expect(r.isValid).toBe(true)
    expect(r.mcqs).toHaveLength(1)
    expect(r.mcqs![0]).toMatchObject({ q: base.q, opts: base.opts, answer: 0, explanation: "Because." })
    expect(r.mcqs![0].id).toBeTruthy()
  })

  it("rejects non-array and empty input", () => {
    expect(validateMCQs({} as any).isValid).toBe(false)
    expect(validateMCQs([]).isValid).toBe(false)
  })

  it("reports missing q / opts / answer", () => {
    const r = validateMCQs([{ opts: ["a", "b"], answer: 0 }, { q: "x", answer: 0 }, { q: "x", opts: ["a", "b"] }])
    expect(r.isValid).toBe(false)
    expect(r.mcqs).toBeUndefined()
    expect(r.errors.map((e) => [e.mcqIndex, e.field])).toEqual([[0, "q"], [1, "opts"], [2, "answer"]])
  })

  it("requires at least 2 options", () => {
    const r = validateMCQs([{ q: "x", opts: ["a"], answer: 0 }])
    expect(r.errors[0].message).toMatch(/2 options/)
  })

  it("rejects non-array options", () => {
    const r = validateMCQs([{ q: "x", opts: "abc", answer: 0 }])
    expect(r.errors.some((e) => e.field === "opts")).toBe(true)
  })

  it("rejects out-of-range answers", () => {
    expect(validateMCQs([{ ...base, answer: 3 }]).errors[0].message).toMatch(/out of range/)
    expect(validateMCQs([{ ...base, answer: -1 }]).isValid).toBe(false)
  })

  it("rejects non-integer answers", () => {
    expect(validateMCQs([{ ...base, answer: 1.5 }]).errors[0].message).toMatch(/integer/)
  })

  it("rejects a string answer by default", () => {
    const r = validateMCQs([{ ...base, answer: "Paris" }])
    expect(r.isValid).toBe(false)
    expect(r.errors[0].message).toMatch(/integer/)
  })

  describe("allowAnswerText", () => {
    const opt = { allowAnswerText: true }
    it("matches exactly", () => {
      expect(validateMCQs([{ ...base, answer: "Rome" }], opt).mcqs![0].answer).toBe(1)
    })
    it("matches trimmed and case-insensitive", () => {
      expect(validateMCQs([{ ...base, answer: "  bERLIN " }], opt).mcqs![0].answer).toBe(2)
    })
    it("prefers an exact match over a case-insensitive one", () => {
      const r = validateMCQs([{ q: "x", opts: ["yes", "Yes"], answer: "Yes" }], opt)
      expect(r.mcqs![0].answer).toBe(1)
    })
    it("errors mentioning an unknown answer", () => {
      const r = validateMCQs([{ ...base, answer: "Madrid" }], opt)
      expect(r.isValid).toBe(false)
      expect(r.errors[0].message).toContain("Madrid")
    })
    it("still accepts numeric answers", () => {
      expect(validateMCQs([{ ...base, answer: 2 }], opt).mcqs![0].answer).toBe(2)
    })
  })

  it("accepts question / options / correctAnswer aliases", () => {
    const r = validateMCQs([{ question: "Q?", options: ["a", "b"], correctAnswer: 1 }])
    expect(r.isValid).toBe(true)
    expect(r.mcqs![0]).toMatchObject({ q: "Q?", opts: ["a", "b"], answer: 1 })
  })

  it("keeps easy/keywords/memory when present and omits them otherwise", () => {
    const r = validateMCQs([{ ...base, easy: "E", keywords: "K", memory: "M" }, base])
    expect(r.mcqs![0]).toMatchObject({ easy: "E", keywords: "K", memory: "M" })
    expect(r.mcqs![1]).not.toHaveProperty("easy")
    expect(r.mcqs![1]).not.toHaveProperty("keywords")
    expect(r.mcqs![1]).not.toHaveProperty("memory")
  })
})
