import { describe, expect, it } from "vitest"
import { validateMCQs } from "../lib/mcq-validation"

const item = (answer: unknown, options: unknown = { A: "Scolex", B: "Neck", C: "Proglottid", D: "Rostellum" }) => ({
  id: 1,
  section: "SECTION 1: CESTODES",
  question: "Which segment contains the eggs?",
  options,
  answer,
  explanation: "Proglottids carry the eggs.",
})

describe("file import: options keyed by letter", () => {
  it("accepts options as an object and the answer as a letter", () => {
    const result = validateMCQs([item("C")], { allowAnswerText: true })
    expect(result.isValid).toBe(true)
    expect(result.mcqs?.[0].opts).toEqual(["Scolex", "Neck", "Proglottid", "Rostellum"])
    expect(result.mcqs?.[0].answer).toBe(2)
    expect(result.mcqs?.[0].explanation).toBe("Proglottids carry the eggs.")
  })

  it("accepts letter variants and option text", () => {
    for (const answer of ["c", "C)", "(C)", "C.", "Option C", "Proglottid"]) {
      const result = validateMCQs([item(answer)], { allowAnswerText: true })
      expect(result.mcqs?.[0].answer, answer).toBe(2)
    }
  })

  it("orders object options by label, whatever the key order", () => {
    const result = validateMCQs([item("B", { C: "Three", A: "One", B: "Two" })], { allowAnswerText: true })
    expect(result.mcqs?.[0].opts).toEqual(["One", "Two", "Three"])
    expect(result.mcqs?.[0].answer).toBe(1)
  })

  it("accepts a letter answer with array options", () => {
    const result = validateMCQs([item("D", ["a", "b", "c", "d"])], { allowAnswerText: true })
    expect(result.mcqs?.[0].answer).toBe(3)
  })

  it("rejects a letter that is not an option", () => {
    const result = validateMCQs([item("E")], { allowAnswerText: true })
    expect(result.isValid).toBe(false)
  })

  it("keeps saved data strict (no letters or objects outside file import)", () => {
    expect(validateMCQs([item("C")]).isValid).toBe(false)
  })
})
