import { describe, it, expect } from "vitest"
import { sanitizeHtml, htmlToPlainText } from "@/lib/safe-html"

describe("safe-html without a window (node)", () => {
  it("has no window", () => {
    expect(typeof window).toBe("undefined")
  })
  it("sanitizeHtml returns '' and never raw HTML", () => {
    expect(sanitizeHtml("<b>ok</b>")).toBe("")
    expect(sanitizeHtml("<img src=x onerror=alert(1)>")).toBe("")
  })
  it("htmlToPlainText falls back to tag stripping", () => {
    expect(htmlToPlainText("<p>Hi <b>there</b></p>")).toBe("Hi there")
  })
})
