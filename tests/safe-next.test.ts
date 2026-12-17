import { describe, expect, it } from "vitest"
import { safeNextPath } from "@/lib/safe-next"

describe("safeNextPath", () => {
  it("accepts same-site paths", () => {
    expect(safeNextPath("/s/abc123")).toBe("/s/abc123")
    expect(safeNextPath("/mcqs?x=1#y")).toBe("/mcqs?x=1#y")
  })

  it("rejects anything that could leave the site", () => {
    for (const bad of [
      "https://evil.com",
      "//evil.com",
      "/\\evil.com",
      "/\\/evil.com",
      "\\\\evil.com",
      "evil.com",
      "/\tevil",
      "/a\nb",
      "/" + "a".repeat(200),
      "",
      null,
      undefined,
      42,
    ]) {
      expect(safeNextPath(bad), String(bad)).toBeNull()
    }
  })
})
