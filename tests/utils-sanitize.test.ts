import { describe, it, expect } from "vitest"
import { sanitizeParsedJSON } from "@/lib/utils"

describe("sanitizeParsedJSON", () => {
  it("turns an AI '/n' typo into a newline", () => {
    expect(sanitizeParsedJSON("studies/nAnalytic")).toBe("studies\nAnalytic")
  })
  it.each(["yes/no", "/news/today", "input/Text"])("leaves %s unchanged", (s) => {
    expect(sanitizeParsedJSON(s)).toBe(s)
  })
  it("handles repeated /n", () => {
    expect(sanitizeParsedJSON("line1/n/nLine3")).toBe("line1\n\nLine3")
  })
  it("converts literal backslash-n and backslash-t", () => {
    expect(sanitizeParsedJSON("a\\nb")).toBe("a\nb")
    expect(sanitizeParsedJSON("a\\tb")).toBe("a\tb")
  })
  it("leaves data: and http(s) strings untouched", () => {
    const d = "data:image/png;base64,AB/nCD/tEF/nGH=="
    expect(sanitizeParsedJSON(d)).toBe(d)
    expect(sanitizeParsedJSON("https://x.com/a/nB")).toBe("https://x.com/a/nB")
    expect(sanitizeParsedJSON("http://x.com/a\\nB")).toBe("http://x.com/a\\nB")
  })
  it("leaves image keys untouched even for plain text", () => {
    const o = sanitizeParsedJSON({ imageUrl: "a/nB", originalImageUrl: "c/nD", image: "e\\nF", q: "a/nB" })
    expect(o).toEqual({ imageUrl: "a/nB", originalImageUrl: "c/nD", image: "e\\nF", q: "a\nB" })
  })
  it("recurses into nested arrays and objects and keeps non-strings", () => {
    const out = sanitizeParsedJSON([{ q: "a/nB", opts: ["x/nY", "z"], n: 3, b: true, z: null, deep: { t: ["p/tQ"] } }])
    expect(out).toEqual([{ q: "a\nB", opts: ["x\nY", "z"], n: 3, b: true, z: null, deep: { t: ["p\tQ"] } }])
  })
})
