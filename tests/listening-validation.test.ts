import { describe, it, expect } from "vitest"
import { validateListeningQuestions } from "@/lib/listening-validation"

describe("validateListeningQuestions", () => {
  it("rejects non-array / empty", () => {
    expect(validateListeningQuestions({} as any).isValid).toBe(false)
    expect(validateListeningQuestions([]).isValid).toBe(false)
  })
  it("accepts q / word / question for the text", () => {
    const r = validateListeningQuestions([{ q: "a" }, { word: "b" }, { question: "c" }])
    expect(r.questions!.map((x) => x.q)).toEqual(["a", "b", "c"])
  })
  it("requires text", () => {
    const r = validateListeningQuestions([{ a: "x" }])
    expect(r.isValid).toBe(false)
    expect(r.errors[0].field).toBe("q")
  })
  it("accepts a / answer", () => {
    const r = validateListeningQuestions([{ q: "a", a: "A1" }, { q: "b", answer: "A2" }, { q: "c" }])
    expect(r.questions!.map((x) => x.a)).toEqual(["A1", "A2", undefined])
    expect(r.questions![2]).not.toHaveProperty("a")
  })
  it("accepts imageUrl / image", () => {
    const r = validateListeningQuestions([{ q: "a", imageUrl: "u1" }, { q: "b", image: "u2" }])
    expect(r.questions!.map((x) => x.imageUrl)).toEqual(["u1", "u2"])
  })
  it("keeps easy / keywords / memory / originalImageUrl", () => {
    const r = validateListeningQuestions([{ q: "a", easy: "e", keywords: "k", memory: "m", originalImageUrl: "o" }])
    expect(r.questions![0]).toMatchObject({ easy: "e", keywords: "k", memory: "m", originalImageUrl: "o" })
  })
  it("rejects MCQ files", () => {
    for (const k of ["opts", "options"]) {
      const r = validateListeningQuestions([{ q: "a", [k]: ["x", "y"] }])
      expect(r.isValid).toBe(false)
      expect(r.errors[0].message).toBe("This file is for MCQs. Please import it in the MCQ editor.")
    }
  })
  it("rejects Reading files", () => {
    for (const k of ["header", "content"]) {
      const r = validateListeningQuestions([{ q: "a", [k]: "x" }])
      expect(r.isValid).toBe(false)
      expect(r.errors[0].message).toBe("This file is for Reading Passages. Please import it in the Reading editor.")
    }
  })
})
