import { describe, it, expect } from "vitest"
import { parseJSONFile } from "@/lib/mcq-file-handler"
import { parseReadingJSONFile } from "@/lib/reading-file-handler"
import { parseListeningJSONFile } from "@/lib/listening-file-handler"

const file = (s: string) => new File([s], "x.json", { type: "application/json" })

// Copied verbatim from components/how-to-import-modal.tsx
const MCQ_FORMAT = `[\n  {\n    "q": "What is the chemical formula for water?",\n    "options": ["H<sub>2</sub>O", "CO<sub>2</sub>", "O<sub>2</sub>", "NaCl"],\n    "answer": "H<sub>2</sub>O",\n    "explanation": "Water is two hydrogen atoms and one oxygen atom.<br><br><b>Note:</b> Easy to remember!"\n  }\n]`
const READING_FORMAT = `[\n  {\n    "title": "Passage Title",\n    "content": "Paragraph 1...\\n\\nParagraph 2...",\n    "questions": [\n      {\n        "q": "What does <b>HTML</b> stand for?",\n        "options": ["A", "B", "C"],\n        "answer": "A"\n      }\n    ]\n  }\n]`
const LISTENING_FORMAT = `[\n  {\n    "q": "Water",\n    "a": "<b>H<sub>2</sub>O</b><br><br><b>Note:</b> Essential for life."\n  },\n  {\n    "q": "Benevolent",\n    "a": "Well meaning and kindly"\n  }\n]`

const IMG = "data:image/png;base64,AB/nCD/tEF/nGH=="

describe("documented import formats", () => {
  it("MCQ format imports", async () => {
    const r = await parseJSONFile(file(MCQ_FORMAT))
    expect(r.errors).toEqual([])
    expect(r.mcqs![0].answer).toBe(0)
    expect(r.mcqs![0].opts[0]).toBe("H<sub>2</sub>O")
    expect(r.mcqs![0].explanation).toContain("<br><br><b>Note:</b>")
  })
  it("Reading format imports", async () => {
    const r = await parseReadingJSONFile(file(READING_FORMAT))
    expect(r.errors).toEqual([])
    const p = r.passages![0]
    expect(p.header).toBe("Passage Title")
    expect(p.content).toBe("Paragraph 1...\n\nParagraph 2...")
    expect(p.questions[0]).toMatchObject({ id: "q1", text: "What does <b>HTML</b> stand for?", answer: "A", options: ["A", "B", "C"] })
  })
  it("Audio Flashcard format imports", async () => {
    const r = await parseListeningJSONFile(file(LISTENING_FORMAT))
    expect(r.errors).toEqual([])
    expect(r.questions).toHaveLength(2)
    expect(r.questions![0].a).toBe("<b>H<sub>2</sub>O</b><br><br><b>Note:</b> Essential for life.")
    expect(r.questions![1]).toMatchObject({ q: "Benevolent", a: "Well meaning and kindly" })
  })
})

describe("invalid JSON", () => {
  it.each([
    ["mcq", parseJSONFile],
    ["reading", parseReadingJSONFile],
    ["listening", parseListeningJSONFile],
  ] as const)("%s importer reports a parsing error", async (_n, fn) => {
    const r = await fn(file("{ nope"))
    expect(r.isValid).toBe(false)
    expect(r.errors[0].message).toMatch(/^JSON parsing error/)
  })
})

describe("round trips (export -> import)", () => {
  it("MCQ", async () => {
    const mcqs = [
      { id: "1", q: "Q1\nline2", opts: ["a", "b", "c"], answer: 2, explanation: "E\n\nF", easy: "easy", keywords: "kw", memory: "mem" },
      { id: "2", q: "Q2", opts: ["x", "y"], answer: 0, explanation: "" },
    ]
    const r = await parseJSONFile(file(JSON.stringify(mcqs, null, 2)))
    expect(r.errors).toEqual([])
    expect(r.mcqs!.map(({ id, ...rest }) => rest)).toEqual(mcqs.map(({ id, ...rest }) => rest))
  })

  it("Reading", async () => {
    const passages = [
      {
        id: "p1", header: "Header", content: "Para 1\n\nPara 2",
        globalOptions: ["True", "False", "Not Given"],
        questions: [
          { id: "q1", text: "T1", answer: "True", options: ["True", "False"], easy: "e", keywords: "k", memory: "m" },
          { id: "q2", text: "T2", answer: "False" },
        ],
      },
    ]
    const r = await parseReadingJSONFile(file(JSON.stringify(passages, null, 2)))
    expect(r.errors).toEqual([])
    const p = r.passages![0]
    expect(p).toEqual(passages[0])
  })

  it("Listening (export strips id)", async () => {
    const qs = [
      { id: "l1", q: "Word", a: "Meaning", imageUrl: IMG, originalImageUrl: IMG + "orig", easy: "e", keywords: "k", memory: "m" },
      { id: "l2", q: "Other" },
    ]
    const exported = JSON.stringify(qs.map(({ id, ...rest }) => rest), null, 2)
    const r = await parseListeningJSONFile(file(exported))
    expect(r.errors).toEqual([])
    expect(r.questions!.map(({ id, ...rest }) => rest)).toEqual(qs.map(({ id, ...rest }) => rest))
    expect(r.questions![0].imageUrl).toBe(IMG)
  })
})
