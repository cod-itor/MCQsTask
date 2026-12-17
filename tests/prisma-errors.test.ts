import { describe, expect, it } from "vitest"
import { isMissingTableError } from "@/lib/prisma-errors"

describe("isMissingTableError", () => {
  it("recognises a missing table from a Prisma query (P2021)", () => {
    expect(isMissingTableError({ code: "P2021" })).toBe(true)
  })
  it("recognises a missing table from a raw query (P2010 with Postgres 42P01)", () => {
    expect(isMissingTableError({ code: "P2010", meta: { code: "42P01" } })).toBe(true)
  })
  it("ignores other errors", () => {
    expect(isMissingTableError({ code: "P2010", meta: { code: "23505" } })).toBe(false)
    expect(isMissingTableError({ code: "P2002" })).toBe(false)
    expect(isMissingTableError(new Error("boom"))).toBe(false)
    expect(isMissingTableError(null)).toBe(false)
  })
})
