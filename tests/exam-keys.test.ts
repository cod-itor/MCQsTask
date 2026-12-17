import { describe, it, expect } from "vitest"
import { getAnswerIndexForKey } from "@/lib/exam-keys"

const k = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) =>
  getAnswerIndexForKey({ key, ctrlKey: false, metaKey: false, altKey: false, ...mods })

describe("getAnswerIndexForKey", () => {
  it("maps letters", () => {
    expect(k("a")).toBe(0)
    expect(k("A")).toBe(0)
    expect(k("d")).toBe(3)
    expect(k("z")).toBe(25)
  })
  it.each([
    "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Backspace", "Control", "Alt", "Meta",
    "CapsLock", "Delete", "Enter", "Escape", "Tab", "Shift", "F1", "1", " ",
  ])("returns null for %j", (key) => {
    expect(k(key)).toBeNull()
  })
  it.each(["ctrlKey", "metaKey", "altKey"] as const)("returns null for c with %s", (m) => {
    expect(k("c", { [m]: true })).toBeNull()
  })
})
