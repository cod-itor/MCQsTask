// @vitest-environment jsdom
import { describe, it, expect } from "vitest"
import { sanitizeHtml, htmlToPlainText } from "@/lib/safe-html"

describe("sanitizeHtml (jsdom)", () => {
  it("keeps allowed formatting tags", () => {
    const html = "<p><b>b</b><i>i</i><u>u</u><strong>s</strong><em>e</em><br>H<sub>2</sub>O x<sup>2</sup></p><ul><li>one</li></ul>"
    expect(sanitizeHtml(html)).toBe(html)
  })
  it("keeps colour styles but drops class and layout styles", () => {
    const out = sanitizeHtml('<span style="color:red; position:fixed; inset:0; z-index:9999" class="fixed inset-0">hi</span>')
    expect(out).toContain('style="color: red"')
    expect(out).not.toContain("class=")
    expect(out).not.toContain("position")
    expect(out).not.toContain("z-index")
  })

  it("removes a style that has nothing safe left", () => {
    const out = sanitizeHtml('<a href="https://x.com" style="position:fixed;top:0;left:0;width:100%;height:100%">x</a>')
    expect(out).not.toContain("style=")
    expect(sanitizeHtml('<b style="background-color:url(https://e.vil)">x</b>')).not.toContain("url(")
  })
  it("keeps links and forces target/rel", () => {
    const d = document.createElement("div")
    d.innerHTML = sanitizeHtml('<a href="https://example.com" target="_self" rel="x">go</a>')
    const a = d.querySelector("a")!
    expect(a.getAttribute("href")).toBe("https://example.com")
    expect(a.getAttribute("target")).toBe("_blank")
    expect(a.getAttribute("rel")).toBe("noopener noreferrer")
  })
  it("removes script tags", () => {
    const out = sanitizeHtml("a<script>alert(1)</script>b")
    expect(out).toBe("ab")
  })
  it("removes event handlers", () => {
    const out = sanitizeHtml("<img src=x onerror=alert(1)>")
    expect(out).not.toMatch(/onerror/i)
    expect(sanitizeHtml('<b onclick="x()">t</b>')).toBe("<b>t</b>")
  })
  it("removes javascript: hrefs", () => {
    const out = sanitizeHtml('<a href="javascript:alert(1)">x</a>')
    expect(out).not.toMatch(/javascript/i)
  })
  it("removes iframes and forms", () => {
    expect(sanitizeHtml('<iframe src="https://e.com"></iframe>t')).toBe("t")
    const out = sanitizeHtml('<form action="/x"><input name="a"><button>go</button></form>t')
    expect(out).not.toMatch(/<form|<input|<button/i)
    expect(out).toContain("t")
  })
  it("returns empty string for null/undefined/empty", () => {
    expect(sanitizeHtml(null)).toBe("")
    expect(sanitizeHtml(undefined)).toBe("")
    expect(sanitizeHtml("")).toBe("")
  })
})

describe("htmlToPlainText (jsdom)", () => {
  it("strips tags and collapses whitespace", () => {
    expect(htmlToPlainText("<p>Hello   <b>big</b>\n\nworld</p><br>!")).toBe("Hello big world!")
  })
  it("handles empty input", () => {
    expect(htmlToPlainText(null)).toBe("")
    expect(htmlToPlainText("")).toBe("")
  })
})
