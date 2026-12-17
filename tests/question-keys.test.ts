import { describe, expect, it } from "vitest"
import { hasUniqueIds, resultsWithUniqueIds, uniqueIds } from "@/lib/question-keys"

describe("question keys for legacy sets", () => {
  it("only treats non-empty, unrepeated ids as unique", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "b" }, { id: "" }, {}, { id: "c" }]
    expect([...uniqueIds(items)].sort()).toEqual(["a", "c"])
    expect(hasUniqueIds(items)).toBe(false)
    expect(hasUniqueIds([{ id: "a" }, { id: "b" }])).toBe(true)
    expect(hasUniqueIds([{}, {}, {}])).toBe(false)
  })

  it("drops per-question results that can't name one question", () => {
    const items = [{ id: "a" }, { id: "dup" }, { id: "dup" }, {}]
    const results = [
      { questionId: "a", correct: true },
      { questionId: "dup", correct: false },
      { questionId: undefined, correct: true },
    ]
    expect(resultsWithUniqueIds(results, items)).toEqual([{ questionId: "a", correct: true }])
  })
})
