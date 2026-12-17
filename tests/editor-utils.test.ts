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
  it("ignores key order (the database returns jsonb keys reordered)", () => {
    const edited = [{ id: "1", q: "Word", a: "Answer" }]
    const saved = [{ a: "Answer", q: "Word", id: "1" }]
    expect(areListsEqual(edited, saved)).toBe(true)
    expect(areListsEqual(edited, [{ a: "Other", q: "Word", id: "1" }])).toBe(false)
  })
  it("treats a missing key and an undefined one as equal", () => {
    expect(areListsEqual([{ id: "1", imageUrl: undefined }], [{ id: "1" }])).toBe(true)
  })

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
  it("only compares changed items", () => {
    // Unchanged items keep their identity: they must not even be read.
    const untouchable = () =>
      new Proxy({ big: "x" }, { get: () => { throw new Error("read an unchanged item") }, ownKeys: () => { throw new Error("read an unchanged item") } })
    const shared1 = untouchable()
    const shared2 = untouchable()
    const a = [shared1, { x: 1 }, shared2]
    const b = [shared1, { x: 1 }, shared2]
    expect(areListsEqual(a, b)).toBe(true)
    expect(areListsEqual(a, [shared1, { x: 2 }, shared2])).toBe(false)
  })
})
