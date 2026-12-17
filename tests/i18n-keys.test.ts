import { describe, expect, it } from "vitest"
import { en } from "@/messages/en"
import { km } from "@/messages/km"
import { formatMessage, translate } from "@/lib/i18n/translate"

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe("i18n dictionaries", () => {
  it("English and Khmer have exactly the same keys", () => {
    const enKeys = Object.keys(en).sort()
    const kmKeys = Object.keys(km).sort()
    expect(kmKeys.filter((k) => !(k in en))).toEqual([])
    expect(enKeys.filter((k) => !(k in km))).toEqual([])
    expect(kmKeys).toEqual(enKeys)
  })

  it("no message is empty", () => {
    for (const [key, value] of [...Object.entries(en), ...Object.entries(km)]) {
      expect(value.trim(), key).not.toBe("")
    }
  })

  it("Khmer keeps every placeholder of the English message", () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      const enNames = new Set(placeholders(en[key]))
      const kmNames = new Set(placeholders(km[key]))
      expect([...kmNames].sort(), key).toEqual([...enNames].sort())
    }
  })
})

describe("translate", () => {
  it("fills placeholders and picks plural forms", () => {
    expect(formatMessage("{count} question|{count} questions", { count: 1 })).toBe("1 question")
    expect(formatMessage("{count} question|{count} questions", { count: 3 })).toBe("3 questions")
    expect(formatMessage("Hi {name}", { name: "Ann" })).toBe("Hi Ann")
    expect(formatMessage("Hi {name}")).toBe("Hi {name}")
  })

  it("translates per locale", () => {
    expect(translate("en", "common.cancel")).toBe("Cancel")
    expect(translate("km", "common.cancel")).toBe("បោះបង់")
  })
})
