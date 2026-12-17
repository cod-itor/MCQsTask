import { describe, expect, it } from "vitest"
import { keepLoadedContent, processDbSubjects } from "@/lib/subject-state"
import { getSetCount, getSetEditedAt, isSetContentLoaded } from "@/lib/set-meta"
import type { MCQ, MCQSet } from "@/lib/types"

const mcq = (id: string): MCQ => ({ id, q: `Q ${id}`, opts: ["a", "b"], answer: 0 })

// What getSubjects() returns now: metadata with a count, no content.
const metaSubjects = (setUpdatedAt: string) => [
  {
    id: "s1",
    name: "Biology",
    isFavorite: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    practiceSets: [
      { id: "m1", subjectId: "s1", title: "Cells", type: "mcq", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: setUpdatedAt, count: 3 },
      { id: "m2", subjectId: "s1", title: "Genes", type: "mcq", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: setUpdatedAt, count: 2 },
      { id: "r1", subjectId: "s1", title: "Texts", type: "reading", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: setUpdatedAt, count: 4 },
      { id: "l1", subjectId: "s1", title: "Words", type: "listening", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: setUpdatedAt, count: 7 },
    ],
  },
]

describe("processDbSubjects", () => {
  it("builds unloaded sets with their counts from metadata", () => {
    const data = processDbSubjects(metaSubjects("2026-01-03T00:00:00.000Z"))
    const [cells] = data.newMcqSets.s1
    expect(isSetContentLoaded(cells)).toBe(false)
    expect(cells.mcqs).toEqual([])
    expect(getSetCount(cells)).toBe(3)
    expect(getSetEditedAt(cells)).toBe(Date.parse("2026-01-03T00:00:00.000Z"))
    expect(getSetCount(data.newReadingSets.s1[0])).toBe(4)
    expect(getSetCount(data.newListeningSets.s1[0])).toBe(7)
    // The subject's question count adds up the MCQ sets' counts.
    expect(data.newSubjects[0]).toMatchObject({ id: "s1", isFavorite: true, mcqCount: 5 })
  })

  it("treats sets that come with content (the offline copy) as loaded", () => {
    const data = processDbSubjects([
      {
        id: "s1",
        name: "Offline",
        createdAt: 1,
        practiceSets: [{ id: "m1", type: "mcq", title: "Saved", createdAt: 1, content: [mcq("a"), mcq("b")] }],
      },
    ])
    const [set] = data.newMcqSets.s1
    expect(isSetContentLoaded(set)).toBe(true)
    expect(set.mcqs).toHaveLength(2)
    expect(getSetCount(set)).toBe(2)
    expect(data.newSubjects[0].mcqCount).toBe(2)
  })

  it("never trusts the shape of stored content", () => {
    const data = processDbSubjects([
      { id: "s1", name: "x", createdAt: 1, practiceSets: [{ id: "m1", type: "mcq", title: "Bad", createdAt: 1, content: { nope: 1 } }] },
    ])
    expect(data.newMcqSets.s1[0].mcqs).toEqual([])
  })
})

describe("keepLoadedContent", () => {
  const loadedCells = (updatedAt: number): MCQSet => ({
    id: "m1",
    subjectId: "s1",
    name: "Cells",
    createdAt: 0,
    updatedAt,
    count: 3,
    mcqs: [mcq("a"), mcq("b"), mcq("c")],
  })

  it("keeps content already loaded when the set hasn't changed", () => {
    const t = "2026-01-03T00:00:00.000Z"
    const next = processDbSubjects(metaSubjects(t)).newMcqSets
    const merged = keepLoadedContent({ s1: [loadedCells(Date.parse(t))] }, next)
    expect(isSetContentLoaded(merged.s1[0])).toBe(true)
    expect(merged.s1[0].mcqs).toHaveLength(3)
    // The other set stays unloaded.
    expect(isSetContentLoaded(merged.s1[1])).toBe(false)
  })

  it("takes the new metadata (e.g. a rename) but keeps the content", () => {
    const t = "2026-01-03T00:00:00.000Z"
    const meta = metaSubjects(t)
    meta[0].practiceSets[0].title = "Cells (renamed)"
    const merged = keepLoadedContent({ s1: [loadedCells(Date.parse(t))] }, processDbSubjects(meta).newMcqSets)
    expect(merged.s1[0].name).toBe("Cells (renamed)")
    expect(merged.s1[0].mcqs).toHaveLength(3)
    expect("contentLoaded" in merged.s1[0]).toBe(false)
  })

  it("drops content the server has a newer version of, so it loads again", () => {
    const next = processDbSubjects(metaSubjects("2026-01-05T00:00:00.000Z")).newMcqSets
    const merged = keepLoadedContent({ s1: [loadedCells(Date.parse("2026-01-03T00:00:00.000Z"))] }, next)
    expect(isSetContentLoaded(merged.s1[0])).toBe(false)
    expect(getSetCount(merged.s1[0])).toBe(3)
  })

  it("forgets deleted sets", () => {
    const merged = keepLoadedContent({ s1: [loadedCells(1)] }, { s1: [] })
    expect(merged.s1).toEqual([])
  })
})
