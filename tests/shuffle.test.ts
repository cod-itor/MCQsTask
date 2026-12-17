import { describe, it, expect } from "vitest"
import { shuffleArray } from "@/lib/shuffle"

describe("shuffleArray", () => {
  it("returns a new array and does not mutate input", () => {
    const input = [1, 2, 3, 4, 5]
    const copy = [...input]
    const out = shuffleArray(input)
    expect(out).not.toBe(input)
    expect(input).toEqual(copy)
  })
  it("keeps the same elements (multiset)", () => {
    const input = [1, 1, 2, 3, 3, 3, 9]
    expect([...shuffleArray(input)].sort()).toEqual([...input].sort())
  })
  it("handles empty and single-element arrays", () => {
    expect(shuffleArray([])).toEqual([])
    expect(shuffleArray(["x"])).toEqual(["x"])
  })
  it("is deterministic with a deterministic random", () => {
    // random() = 0 => j = 0 each time
    expect(shuffleArray([1, 2, 3, 4], () => 0)).toEqual([2, 3, 4, 1])
    // random() just below 1 => j = i (no swaps)
    expect(shuffleArray([1, 2, 3, 4], () => 0.999999)).toEqual([1, 2, 3, 4])
    let s = 7
    const lcg = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    const a = shuffleArray([1, 2, 3, 4, 5], lcg)
    s = 7
    expect(shuffleArray([1, 2, 3, 4, 5], lcg)).toEqual(a)
  })
  it("is unbiased: all permutations of [0,1,2] ~ 1/6", () => {
    const N = 20000
    const counts = new Map<string, number>()
    for (let i = 0; i < N; i++) {
      const key = shuffleArray([0, 1, 2]).join("")
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    expect(counts.size).toBe(6)
    for (const c of counts.values()) {
      expect(c / N).toBeGreaterThan(1 / 6 - 0.02)
      expect(c / N).toBeLessThan(1 / 6 + 0.02)
    }
  })
})
