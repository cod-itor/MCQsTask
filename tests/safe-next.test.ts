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
      "/\t/evil.com",
      "/%2F/evil.com",
      "/%2f%2fevil.com",
      "/%5Cevil.com",
      "/%09/evil.com",
      "/%E0%A4%A",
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

describe("safeNextPath with query-string values (as /auth/confirm reads them)", () => {
  const fromQuery = (raw: string) => new URLSearchParams(`next=${raw}`).get("next")

  it("rejects encoded tricks", () => {
    for (const raw of ["/%09/evil.com", "//evil.com", "/%5Cevil.com", "/\\evil.com", "%2F%2Fevil.com", "/%2509/evil.com", "https://evil.com"]) {
      expect(safeNextPath(fromQuery(raw)), raw).toBeNull()
    }
  })

  it("keeps normal paths", () => {
    expect(safeNextPath(fromQuery("/home"))).toBe("/home")
    expect(safeNextPath(fromQuery("%2Fs%2Fabc"))).toBe("/s/abc")
  })
})
