import { describe, expect, it } from "vitest"
import {
  finalizeImport,
  findDuplicates,
  formatRanges,
  itemsToFile,
  numberingReport,
  parseImport,
  parseParts,
  removeDuplicates,
  withMcqAnswer,
  withReadingAnswer,
  withoutReadingQuestion,
  type McqDraft,
} from "@/lib/import"
import { readJson } from "@/lib/import/json-repair"
import { resolveAnswer, isContinueMarker } from "@/lib/import/text-utils"
import { buildPrompt, CONTINUE_MARKER } from "@/lib/import/prompt"
import { EXAMPLE_ANSWERS } from "@/lib/import/examples"
import { parseJSONFile } from "@/lib/mcq-file-handler"
import { parseReadingJSONFile } from "@/lib/reading-file-handler"
import { parseListeningJSONFile } from "@/lib/listening-file-handler"

const mcq = (text: string) => parseImport("mcq", text)
const codes = (d: { problems: { code: string }[] }) => d.problems.map((p) => p.code)

const BASIC = `1. What is the capital of France?
A) Berlin
B) Paris
C) Rome
D) Madrid
Answer: B
Explanation: Paris is the capital.`

describe("MCQ text format", () => {
  it("reads the documented format", () => {
    const r = mcq(BASIC)
    expect(r.format).toBe("text")
    expect(r.warnings).toEqual([])
    expect(r.items).toHaveLength(1)
    expect(r.items[0]).toMatchObject({
      number: 1,
      q: "What is the capital of France?",
      opts: ["Berlin", "Paris", "Rome", "Madrid"],
      answer: 1,
      explanation: "Paris is the capital.",
      problems: [],
    })
  })

  it("ignores chatter before and after, and code fences", () => {
    const r = mcq(`Sure! Here are your questions:

\`\`\`
${BASIC}

2. Which planet is red?
A) Mars
B) Venus
Answer: A
\`\`\`

Let me know if you'd like more questions!`)
    expect(r.items.map((i) => i.q)).toEqual(["What is the capital of France?", "Which planet is red?"])
    expect(r.items.every((i) => i.problems.length === 0)).toBe(true)
  })

  it("accepts Q1: / Question 1 / (1) numbering", () => {
    const r = mcq(`Q1: First?
A) x
B) y
Answer: A

Question 2 - Second?
A) x
B) y
Answer: B

(3) Third?
A) x
B) y
Answer: A`)
    expect(r.items.map((i) => [i.number, i.q, i.answer])).toEqual([
      [1, "First?", 0],
      [2, "Second?", 1],
      [3, "Third?", 0],
    ])
  })

  it("accepts the question on the line after 'Question 1'", () => {
    const r = mcq(`Question 1
What is 2 + 2?
A) 3
B) 4
Answer: B`)
    expect(r.items[0]).toMatchObject({ q: "What is 2 + 2?", answer: 1 })
  })

  it('accepts option styles "A." "a)" "(A)" "A -" "[A]"', () => {
    const r = mcq(`1. One?
A. red
b) green
(C) blue
D - pink
[E] gray
Answer: e`)
    expect(r.items[0].opts).toEqual(["red", "green", "blue", "pink", "gray"])
    expect(r.items[0].answer).toBe(4)
  })

  it("accepts 2 to 6 options", () => {
    const two = mcq(`1. True or false: the sky is blue.\nA) True\nB) False\nAnswer: A`).items[0]
    const six = mcq(`1. Pick F\nA) a\nB) b\nC) c\nD) d\nE) e\nF) f\nAnswer: F`).items[0]
    expect(two.opts).toHaveLength(2)
    expect(six.opts).toHaveLength(6)
    expect(six.answer).toBe(5)
  })

  it('reads "Correct answer: Paris" by option text, and "Ans: b"', () => {
    const byText = mcq(`1. Capital of France?\nA) Berlin\nB) Paris\nCorrect answer: Paris`).items[0]
    const ans = mcq(`1. Capital of France?\nA) Berlin\nB) Paris\nAns: b`).items[0]
    expect(byText.answer).toBe(1)
    expect(ans.answer).toBe(1)
  })

  it('reads "Answer: B) Paris", "Answer: (B)" and a numbered answer "Answer: 2"', () => {
    const opts = "\nA) Berlin\nB) Paris\nC) Rome"
    expect(mcq(`1. Q?${opts}\nAnswer: B) Paris`).items[0].answer).toBe(1)
    expect(mcq(`1. Q?${opts}\nAnswer: (B)`).items[0].answer).toBe(1)
    expect(mcq(`1. Q?${opts}\nAnswer: 2`).items[0].answer).toBe(1)
  })

  it("reads a ✓ or * marking the correct option", () => {
    const tick = mcq(`1. Q?\nA) Berlin\nB) Paris ✓\nC) Rome`).items[0]
    const star = mcq(`1. Q?\nA) Berlin\n*B) Paris\nC) Rome`).items[0]
    const trailingStar = mcq(`1. Q?\nA) Berlin\nB) Paris*\nC) Rome`).items[0]
    expect(tick).toMatchObject({ answer: 1, opts: ["Berlin", "Paris", "Rome"], problems: [] })
    expect(star).toMatchObject({ answer: 1, opts: ["Berlin", "Paris", "Rome"] })
    expect(trailingStar.answer).toBe(1)
  })

  it("reads a bolded correct option when there's no Answer line", () => {
    const r = mcq(`**1. Capital of France?**\nA) Berlin\n**B) Paris**\nC) Rome`).items[0]
    expect(r).toMatchObject({ q: "Capital of France?", answer: 1 })
  })

  it("reads Markdown-decorated output (bold labels, headings, bullets)", () => {
    const r = mcq(`### Question 1
**What is H2O?**
- A) Water
- B) Salt
**Answer:** A
**Explanation:** Two hydrogens and one oxygen.`)
    expect(r.items[0]).toMatchObject({ q: "What is H2O?", opts: ["Water", "Salt"], answer: 0, explanation: "Two hydrogens and one oxygen." })
  })

  it("maps Tip, Keywords and Memory to easy, keywords and memory", () => {
    const r = mcq(`${BASIC}
Tip: Think of the Eiffel Tower.
Keywords: France, capital
Memory: P for Paris, P for Pastry`).items[0]
    expect(r).toMatchObject({
      easy: "Think of the Eiffel Tower.",
      keywords: "France, capital",
      memory: "P for Paris, P for Pastry",
    })
  })

  it("flags a missing answer and lets the user fix it", () => {
    const r = mcq(`1. Q?\nA) x\nB) y\n\n2. R?\nA) x\nB) y\nAnswer: A`)
    expect(codes(r.items[0])).toEqual(["noAnswer"])
    expect(codes(r.items[1])).toEqual([])
    const fixed = withMcqAnswer(r.items[0], 1)
    expect(fixed).toMatchObject({ answer: 1, problems: [] })
  })

  it("flags an answer that matches no option", () => {
    const r = mcq(`1. Q?\nA) Berlin\nB) Paris\nAnswer: London`).items[0]
    expect(r.problems).toEqual([{ code: "answerUnmatched", answer: "London" }])
  })

  it("flags too few options and a missing question", () => {
    const r = mcq(`1. Lonely?\nA) only one\nAnswer: A\n\n2.\nA) x\nB) y\nAnswer: A`)
    expect(codes(r.items[0])).toContain("fewOptions")
    expect(codes(r.items[1])).toContain("noQuestion")
  })

  it("reads options written on one line", () => {
    const r = mcq(`1. Capital of France? A) Berlin B) Paris C) Rome D) Madrid\nAnswer: B`).items[0]
    expect(r).toMatchObject({ q: "Capital of France?", opts: ["Berlin", "Paris", "Rome", "Madrid"], answer: 1 })
    const own = mcq(`1. Capital?\nA) Berlin   B) Paris   C) Rome\nAnswer: C`).items[0]
    expect(own.opts).toEqual(["Berlin", "Paris", "Rome"])
  })

  it("reads unnumbered questions as pasted from Word", () => {
    const r = mcq(`What is the capital of France?
A. Berlin
B. Paris
Answer: B

Which ocean is the largest?
A. Atlantic
B. Pacific
Answer: B`)
    expect(r.items.map((i) => [i.q, i.answer])).toEqual([
      ["What is the capital of France?", 1],
      ["Which ocean is the largest?", 1],
    ])
  })

  it("applies an answer key at the end", () => {
    const r = mcq(`1. One?\nA) a\nB) b\n\n2. Two?\nA) a\nB) b\nC) c\n\nAnswer key:\n1. B\n2. C`)
    expect(r.items.map((i) => i.answer)).toEqual([1, 2])
    const inline = mcq(`1. One?\nA) a\nB) b\n\n2. Two?\nA) a\nB) b\n\nAnswers\n1-B, 2-A`)
    expect(inline.items.map((i) => i.answer)).toEqual([1, 0])
  })

  it("reads Khmer text, Khmer numerals, letters and labels", () => {
    const r = mcq(`១. តើរាជធានីនៃប្រទេសកម្ពុជាគឺជាអ្វី?
ក) សៀមរាប
ខ) ភ្នំពេញ
គ) បាត់ដំបង
ឃ) កំពត
ចម្លើយ៖ ខ
ការពន្យល់៖ ភ្នំពេញជារាជធានី។

សំណួរទី ២: ២ + ២ = ?
A) ៣
B) ៤
Answer: B`)
    expect(r.items).toHaveLength(2)
    expect(r.items[0]).toMatchObject({
      number: 1,
      q: "តើរាជធានីនៃប្រទេសកម្ពុជាគឺជាអ្វី?",
      opts: ["សៀមរាប", "ភ្នំពេញ", "បាត់ដំបង", "កំពត"],
      answer: 1,
      explanation: "ភ្នំពេញជារាជធានី។",
    })
    expect(r.items[1]).toMatchObject({ number: 2, answer: 1 })
  })

  it("matches a Khmer answer by its text", () => {
    const r = mcq(`1. រាជធានី?\nA) សៀមរាប\nB) ភ្នំពេញ\nAnswer: ភ្នំពេញ`).items[0]
    expect(r.answer).toBe(1)
  })

  it("ignores the continue marker between batches and keeps multi-line explanations", () => {
    const r = mcq(`${BASIC}
It is also the largest city.

${CONTINUE_MARKER}

2. Next?
A) a
B) b
Answer: A
--- end ---`)
    expect(r.items).toHaveLength(2)
    expect(r.items[0].explanation).toBe("Paris is the capital. It is also the largest city.")
  })

  it("does not take letters inside a sentence for options", () => {
    const r = mcq(`1. B. F. Skinner studied what?
A) Behaviour
B) Plants
Answer: A`).items[0]
    expect(r.q).toBe("B. F. Skinner studied what?")
    expect(r.opts).toEqual(["Behaviour", "Plants"])
  })

  it("never throws on junk", () => {
    for (const junk of ["", "   ", "{{{{", "[1,2", "A)", "Answer: B", "\u0000\u0001", "```json\n```", "1.", "*".repeat(5000)]) {
      expect(() => mcq(junk)).not.toThrow()
    }
    expect(mcq("").warnings).toEqual(["empty"])
    expect(mcq("hello there, nothing here").warnings).toEqual(["nothingFound"])
  })
})

describe("JSON paste", () => {
  it("strips fences and chatter", () => {
    const r = mcq('Here you go!\n```json\n[{"q":"Q?","options":["a","b"],"answer":"b"}]\n```\nEnjoy!')
    expect(r.format).toBe("json")
    expect(r.items[0]).toMatchObject({ q: "Q?", opts: ["a", "b"], answer: 1, problems: [] })
  })

  it("fixes smart quotes, trailing commas and single quotes", () => {
    const smart = mcq(`[{“q”: “Q?”, “options”: [“a”, “b”], “answer”: 0,},]`)
    expect(smart.items[0]).toMatchObject({ q: "Q?", answer: 0 })
    expect(smart.warnings).toContain("jsonRepaired")
    const single = mcq(`[{'q': 'Q?', 'options': ['a', 'b'], 'answer': 'a'}]`)
    expect(single.items[0]).toMatchObject({ q: "Q?", answer: 0 })
  })

  it("accepts a top-level wrapper object and unquoted keys", () => {
    const r = mcq(`{ "title": "Quiz", "questions": [ { q: "Q?", options: ["a", "b"], answer: 1 } ] }`)
    expect(r.items[0]).toMatchObject({ q: "Q?", answer: 1 })
  })

  it("accepts options as an object and a letter answer", () => {
    const r = mcq(`[{"question":"Q?","options":{"A":"x","B":"y","C":"z"},"correct_answer":"C","explanation":"because"}]`)
    expect(r.items[0]).toMatchObject({ opts: ["x", "y", "z"], answer: 2, explanation: "because" })
  })

  it("keeps the complete items of a cut-off reply", () => {
    const r = readJson('[{"q":"a"},{"q":"b"},{"q":"c", "opt')
    expect(r.items).toEqual([{ q: "a" }, { q: "b" }])
  })

  it("warns when reading JSON is pasted into the MCQ step", () => {
    const r = mcq('[{"title":"T","content":"text","questions":[]}]')
    expect(r.warnings).toEqual(["looksLikeReading"])
  })
})

describe("reading text format", () => {
  it("reads the example answer", () => {
    const r = parseImport("reading", EXAMPLE_ANSWERS.reading)
    expect(r.warnings).toEqual([])
    expect(r.items).toHaveLength(1)
    const p = r.items[0]
    expect(p.title).toBe("The Water Cycle")
    expect(p.content).toContain("through [blank].")
    expect(p.content).toContain("\n\nWhen the drops")
    expect(p.wordBank).toEqual(["evaporation", "condensation", "freezing"])
    expect(p.questions).toEqual([
      { number: 1, text: "The sun heats the sea, and water turns into vapour through [blank].", answer: "evaporation" },
      {
        number: 2,
        text: "What makes the drops fall from the clouds?",
        options: ["The wind", "They get heavy", "The sun", "The cold"],
        answer: "They get heavy",
        easy: "The passage says the drops fall when they get heavy.",
      },
    ])
    expect(p.problems).toEqual([])
  })

  it("reads several passages, turns ___ into [blank] and flags a missing answer", () => {
    const r = parseImport(
      "reading",
      `Title: One
Passage:
The cat sat on the ___.
Questions:
1. The cat sat on the ___.
Answer: mat

Title: Two
Passage:
Dogs bark.
Questions:
1. What do dogs do?
A) Bark
B) Fly`
    )
    expect(r.items.map((p) => p.title)).toEqual(["One", "Two"])
    expect(r.items[0].content).toBe("The cat sat on the [blank].")
    expect(r.items[0].questions[0].text).toBe("The cat sat on the [blank].")
    expect(r.items[1].problems).toEqual([{ code: "noAnswer", question: 0 }])
    const fixed = withReadingAnswer(r.items[1], 0, "Bark")
    expect(fixed.problems).toEqual([])
    const removed = withoutReadingQuestion(r.items[1], 0)
    expect(codes(removed)).toEqual(["noQuestions"])
  })

  it("reads the How-to-import JSON shape", () => {
    const r = parseImport("reading", '[{"title":"T","content":"Text","questions":[{"q":"Q?","options":["A","B"],"answer":"B"}]}]')
    expect(r.items[0]).toMatchObject({ title: "T", content: "Text", questions: [{ text: "Q?", answer: "B" }], problems: [] })
  })

  it("says so when plain MCQs are pasted into reading", () => {
    expect(parseImport("reading", BASIC).warnings).toEqual(["looksLikeMcq"])
  })
})

describe("listening text format", () => {
  it("reads the example answer", () => {
    const r = parseImport("listening", EXAMPLE_ANSWERS.listening)
    expect(r.items).toHaveLength(3)
    expect(r.items[0]).toEqual({
      number: 1,
      q: "benevolent",
      a: "kind and wanting to help others",
      easy: "The benevolent teacher stayed late to help her students.",
      problems: [],
    })
  })

  it('reads "word - meaning" lines, with Khmer meanings', () => {
    const r = parseImport("listening", "apple - ផ្លែប៉ោម\nbook – សៀវភៅ\nwater = ទឹក")
    expect(r.items.map((i) => [i.q, i.a])).toEqual([
      ["apple", "ផ្លែប៉ោម"],
      ["book", "សៀវភៅ"],
      ["water", "ទឹក"],
    ])
  })

  it("reads a plain list of words", () => {
    const r = parseImport("listening", "apple\nbanana\ncherry")
    expect(r.items.map((i) => i.q)).toEqual(["apple", "banana", "cherry"])
  })

  it("reads numbered words with the meaning on the next line", () => {
    const r = parseImport("listening", "1. reluctant\nnot willing\n\n2. abundant\nplentiful")
    expect(r.items.map((i) => [i.number, i.q, i.a])).toEqual([
      [1, "reluctant", "not willing"],
      [2, "abundant", "plentiful"],
    ])
  })

  it("says so when MCQs are pasted into listening", () => {
    expect(parseImport("listening", EXAMPLE_ANSWERS.mcq).warnings).toEqual(["looksLikeMcq"])
  })
})

describe("answers", () => {
  it("resolves letters, numbers and text", () => {
    const opts = ["A cat", "Berlin", "Paris"]
    expect(resolveAnswer("A cat", opts)).toBe(0) // the option text, not letter A
    expect(resolveAnswer("b", opts)).toBe(1)
    expect(resolveAnswer("3", opts)).toBe(2)
    expect(resolveAnswer("paris.", opts)).toBe(2)
    expect(resolveAnswer("Z", opts)).toBe(-1)
  })

  it("recognises the continue marker", () => {
    expect(isContinueMarker(CONTINUE_MARKER)).toBe(true)
    expect(isContinueMarker("**--- continue? ---**")).toBe(true)
    expect(isContinueMarker('Reply "continue" for the next 50 questions.')).toBe(true)
    expect(isContinueMarker("Continue reading the passage below")).toBe(false)
  })
})

describe("finalize through the app's validators", () => {
  it("MCQ drafts become valid MCQs with ids; problems are skipped", () => {
    const r = mcq(`${BASIC}\n\n2. No answer?\nA) a\nB) b`)
    const f = finalizeImport("mcq", r.items)
    expect(f.errors).toEqual([])
    expect(f.skipped).toBe(1)
    expect(f.items).toHaveLength(1)
    expect(f.items[0]).toMatchObject({ q: "What is the capital of France?", answer: 1, explanation: "Paris is the capital." })
    expect(f.items[0].id).toMatch(/[0-9a-f-]{36}/)
  })

  it("the file handed to the editors imports through the existing JSON path", async () => {
    const m = finalizeImport("mcq", mcq(EXAMPLE_ANSWERS.mcq).items)
    const viaFile = await parseJSONFile(itemsToFile(m.items))
    expect(viaFile.errors).toEqual([])
    expect(viaFile.mcqs!.map((x) => x.id)).toEqual(m.items.map((x) => x.id))

    const rd = finalizeImport("reading", parseImport("reading", EXAMPLE_ANSWERS.reading).items)
    expect(rd.errors).toEqual([])
    const readingFile = await parseReadingJSONFile(itemsToFile(rd.items))
    expect(readingFile.errors).toEqual([])
    expect(readingFile.passages![0].globalOptions).toEqual(["evaporation", "condensation", "freezing"])

    const ls = finalizeImport("listening", parseImport("listening", EXAMPLE_ANSWERS.listening).items)
    const listeningFile = await parseListeningJSONFile(itemsToFile(ls.items))
    expect(listeningFile.errors).toEqual([])
    expect(listeningFile.questions).toHaveLength(3)
  })

  it("passes the editors' wrong-type checks (keys on the first item)", () => {
    const rd = finalizeImport("reading", parseImport("reading", EXAMPLE_ANSWERS.reading).items).items[0] as object
    expect(Object.keys(rd)).not.toEqual(expect.arrayContaining(["q"]))
    expect("options" in rd || "opts" in rd || "question" in rd || "word" in rd).toBe(false)
    const ls = finalizeImport("listening", parseImport("listening", EXAMPLE_ANSWERS.listening).items).items[0] as object
    expect("opts" in ls || "options" in ls || "header" in ls || "content" in ls).toBe(false)
    const mc = finalizeImport("mcq", mcq(EXAMPLE_ANSWERS.mcq).items).items[0] as object
    expect("opts" in mc && !("header" in mc) && !("content" in mc)).toBe(true)
  })

  it("cleans AI formatting slips like a file import (\"/n\" → line break)", () => {
    const r = mcq(`1. Q?\nA) a\nB) b\nAnswer: A\nExplanation: line one/nLine two`)
    const f = finalizeImport("mcq", r.items)
    expect(f.items[0].explanation).toBe("line one\nLine two")
  })
})

// ---------- Big files ----------

/** Best of 3 runs, so a busy machine (other builds running) doesn't make timing flaky. */
function bestTime(fn: () => void): number {
  let best = Infinity
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now()
    fn()
    best = Math.min(best, performance.now() - t0)
  }
  return best
}

function bigMcqText(from: number, to: number): string {
  const out: string[] = []
  for (let n = from; n <= to; n++) {
    out.push(
      `${n}. Question number ${n}: which option is correct for item ${n}?`,
      `A) First option ${n}`,
      `B) Second option ${n}`,
      `C) Third option ${n}`,
      `D) Fourth option ${n}`,
      `Answer: ${"ABCD"[n % 4]}`,
      `Explanation: Because option ${"ABCD"[n % 4]} is right for ${n}.`,
      ""
    )
  }
  return out.join("\n")
}

describe("big pastes", () => {
  it("parses 300 questions quickly", () => {
    const text = bigMcqText(1, 300)
    const r = mcq(text)
    const ms = bestTime(() => mcq(text))
    expect(r.items).toHaveLength(300)
    expect(r.items.every((i) => i.problems.length === 0)).toBe(true)
    expect(r.items[299].answer).toBe(0)
    expect(ms).toBeLessThan(200)
  })

  it("parses 1,000 questions in well under 200 ms", () => {
    const text = bigMcqText(1, 1000)
    const r = mcq(text)
    expect(r.items).toHaveLength(1000)
    expect(bestTime(() => mcq(text))).toBeLessThan(200)
    const f = finalizeImport("mcq", r.items)
    expect(f.items).toHaveLength(1000)
    expect(bestTime(() => finalizeImport("mcq", r.items))).toBeLessThan(500)
  })

  it("appends parts and reports the running total", () => {
    const r = parseParts("mcq", [bigMcqText(1, 50) + `\n${CONTINUE_MARKER}`, bigMcqText(51, 100), ""])
    expect(r.items).toHaveLength(100)
    expect(r.perPart).toEqual([50, 50])
    expect(r.numbering).toEqual({ gaps: [], duplicates: [], highest: 100 })
    expect(r.duplicateCount).toBe(0)
  })

  it("detects missing questions between parts", () => {
    const r = parseParts("mcq", [bigMcqText(1, 50), bigMcqText(61, 100)])
    expect(r.numbering.gaps).toEqual([[51, 60]])
    expect(formatRanges(r.numbering.gaps)).toBe("51–60")
  })

  it("detects the same part pasted twice", () => {
    const part = bigMcqText(1, 50)
    const r = parseParts("mcq", [part, part])
    expect(r.duplicateCount).toBe(50)
    const unique = removeDuplicates("mcq", r.items)
    expect(unique).toHaveLength(50)
  })

  it("detects repeated numbers that aren't a restart", () => {
    const report = numberingReport([1, 2, 3, 3, 4, 6])
    expect(report.duplicates).toEqual([3])
    expect(report.gaps).toEqual([[5, 5]])
  })

  it("treats numbering that restarts at 1 as sections", () => {
    expect(numberingReport([1, 2, 3, 1, 2, 3])).toEqual({ gaps: [], duplicates: [], highest: 3 })
    expect(numberingReport([1, 2, 4, 1, 2]).gaps).toEqual([[3, 3]])
  })

  it("ignores numbering when most items have none", () => {
    expect(numberingReport([undefined, undefined, 5])).toEqual({ gaps: [], duplicates: [], highest: 5 })
  })

  it("formats many gaps briefly", () => {
    expect(formatRanges([[1, 1], [3, 4], [6, 6], [8, 8], [10, 10], [12, 12]])).toBe("1, 3–4, 6, 8, 10, …")
  })

  it("findDuplicates returns indexes of repeats only", () => {
    const items = mcq(`${BASIC}\n\n${BASIC.replace("1.", "2.")}`).items as McqDraft[]
    expect(findDuplicates("mcq", items)).toEqual([1])
  })
})

describe("prompt", () => {
  it("asks for the simple format, the language, batches and the continue marker", () => {
    const p = buildPrompt({ kind: "mcq", mode: "generate", count: 20, difficulty: "hard", language: "km", notes: "Photosynthesis notes" })
    expect(p).toContain("Write 20 multiple-choice questions")
    expect(p).toContain("Khmer")
    expect(p).toContain("Answer: B")
    expect(p).toContain("Explanation:")
    expect(p).toContain(CONTINUE_MARKER)
    expect(p).toContain("Photosynthesis notes")
    expect(p).toContain("PDF")
  })

  it("convert mode copies every question without a count", () => {
    const p = buildPrompt({ kind: "mcq", mode: "convert", count: 10, difficulty: "mixed", language: "same", notes: "" })
    expect(p).toContain("Copy EVERY question")
    expect(p).toContain("every single question")
    expect(p).not.toContain("Write 10")
  })

  it("the example in each prompt parses with no problems", () => {
    for (const kind of ["mcq", "reading", "listening"] as const) {
      const prompt = buildPrompt({ kind, mode: "generate", count: 5, difficulty: "mixed", language: "en" })
      // The sample block in the prompt is itself valid input.
      const r = parseImport(kind, EXAMPLE_ANSWERS[kind])
      expect(r.items.length, kind).toBeGreaterThan(0)
      expect(r.items.every((i) => i.problems.length === 0), kind).toBe(true)
      expect(prompt.length).toBeLessThan(4000)
    }
  })
})
