import { describe, it, expect, vi, afterEach } from "vitest"
import { formatErrorList, getPayloadSizeError, areListsEqual, MAX_SAVE_BYTES } from "@/lib/editor-utils"

afterEach(() => vi.restoreAllMocks())

describe("formatErrorList", () => {
  it("leaves <= max lines unchanged", () => {
    expect(formatErrorList(["a", "b", "c"])).toBe("a\nb\nc")
    expect(formatErrorList([])).toBe("")
    expect(formatErrorList(["a", "b"], 2)).toBe("a\nb")
  })
  it("truncates with a count", () => {
    expect(formatErrorList(["a", "b", "c", "d", "e"])).toBe("a\nb\nc\n…and 2 more")
    expect(formatErrorList(["a", "b", "c"], 1)).toBe("a\n…and 2 more")
  })
})

describe("getPayloadSizeError", () => {
  it("is 4,300,000", () => expect(MAX_SAVE_BYTES).toBe(4_300_000))
  it("returns null when small or exactly at the limit", () => {
    expect(getPayloadSizeError([{ a: 1 }])).toBeNull()
    // JSON of a string adds 2 quote chars
    expect(getPayloadSizeError("x".repeat(MAX_SAVE_BYTES - 2))).toBeNull()
  })
  it("returns a message with MB values when over", () => {
    const msg = getPayloadSizeError("x".repeat(5_000_000))
    expect(msg).toContain("4.8 MB")
    expect(msg).toContain("4.1 MB")
    expect(msg).toContain("Remove some items")
  })
  it("uses a custom hint", () => {
    expect(getPayloadSizeError("x".repeat(MAX_SAVE_BYTES), "Split it.")).toMatch(/Split it\.$/)
  })
})

describe("areListsEqual", () => {
  it("true for the same reference", () => {
    const a = [{ x: 1 }]
    expect(areListsEqual(a, a)).toBe(true)
  })
  it("true for equal content, different references", () => {
    expect(areListsEqual([{ x: 1 }, { y: [2] }], [{ x: 1 }, { y: [2] }])).toBe(true)
    expect(areListsEqual([], [])).toBe(true)
  })
  it("false when one item differs", () => {
    expect(areListsEqual([{ x: 1 }, { x: 2 }], [{ x: 1 }, { x: 3 }])).toBe(false)
  })
  it("false for different lengths", () => {
    expect(areListsEqual([{ x: 1 }], [{ x: 1 }, { x: 2 }])).toBe(false)
  })
  it("only serialises changed items", () => {
    const shared1 = { big: "a".repeat(100) }
    const shared2 = { big: "b".repeat(100) }
    const a = [shared1, { x: 1 }, shared2]
    const b = [shared1, { x: 1 }, shared2]
    const spy = vi.spyOn(JSON, "stringify")
    expect(areListsEqual(a, b)).toBe(true)
    // only index 1 differs by reference: 2 stringify calls (one per side)
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy.mock.calls.map((c) => c[0])).toEqual([{ x: 1 }, { x: 1 }])
  })
})
