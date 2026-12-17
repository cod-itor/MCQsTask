// Builds the ready-to-paste prompt for ChatGPT, Claude, Gemini… The prompt is in
// English (AIs follow it best); a line tells the AI which language to write in.
// It asks for the simple text format lib/import parses, in batches of about 50 so
// long documents (300+ questions) aren't cut off or summarised.

import type { ImportKind } from "./types"

export type Difficulty = "easy" | "medium" | "hard" | "mixed"
export type OutputLanguage = "en" | "km" | "same"
/** "generate": write new questions from the material. "convert": the material already has questions; copy all of them. */
export type PromptMode = "generate" | "convert"

export interface PromptOptions {
  kind: ImportKind
  mode: PromptMode
  /** Number of questions (generate mode). Ignored when converting: every question is kept. */
  count: number
  difficulty: Difficulty
  language: OutputLanguage
  /** Optional notes or text the user pasted. */
  notes?: string
}

/** Questions per reply before the AI stops and waits for "continue". */
export const BATCH_SIZE = 50
/** The line the AI prints between batches. The parser ignores it. */
export const CONTINUE_MARKER = "--- continue? ---"

export const MIN_COUNT = 1
export const MAX_COUNT = 500

export function clampCount(n: number): number {
  if (!Number.isFinite(n)) return 10
  return Math.min(MAX_COUNT, Math.max(MIN_COUNT, Math.round(n)))
}

const DIFFICULTY: Record<Difficulty, string> = {
  easy: "easy (basic facts, terms and definitions).",
  medium: "medium (a mix of facts and understanding).",
  hard: "hard (deep understanding, applying ideas, and tricky differences between similar ideas).",
  mixed: "mixed (about one third easy, one third medium and one third hard).",
}

const LANGUAGE: Record<OutputLanguage, string> = {
  en: "English",
  km: "Khmer (ខ្មែរ)",
  same: "the same language as my material",
}

function materialSection(notes: string | undefined): string {
  const text = notes?.trim()
  const lines = [
    "MY MATERIAL",
    "- Use the files I attached (PDF, Word, slides, photos or screenshots) and/or the notes below. Read ALL pages, including text inside images and tables.",
    "- Use only facts from my material. Do not invent facts. If something is unclear or unreadable, skip it rather than guess.",
  ]
  if (text) {
    lines.push("", "My notes:", '"""', text, '"""')
  } else {
    lines.push("- If I attached nothing, ask me to attach my material or paste my notes, and wait.")
  }
  return lines.join("\n")
}

function batchRules(total: string): string {
  return [
    "LONG LISTS",
    `- Do not skip, merge or summarise anything. I need ${total}.`,
    `- Write at most ${BATCH_SIZE} per reply. If there are more, stop after ${BATCH_SIZE} and write this line on its own:`,
    CONTINUE_MARKER,
    '- When I reply "continue", carry on from the next number. Keep numbering across replies (51, 52, …), never restart at 1.',
    "- When everything is done, write: --- end ---",
  ].join("\n")
}

function formatRules(labels: string): string[] {
  return [
    "- Plain text only: no introduction, no closing remarks, no tables, no bold, no Markdown, no code block, no JSON.",
    `- Keep the labels exactly as shown, in English (${labels}), even when you write in another language.`,
    "- Leave one empty line between items.",
  ]
}

function mcqPrompt(o: PromptOptions, language: string): string {
  const task =
    o.mode === "convert"
      ? [
          "TASK",
          "My material already contains multiple-choice questions. Copy EVERY question exactly as it is into the format below, in the original order.",
          "- Keep the original wording, options and order of options. Only fix obvious typos.",
          "- If the material marks or lists the correct answer, use it. If it doesn't, work out the correct answer yourself.",
          `- Write each explanation in ${language}.`,
        ]
      : [
          "TASK",
          `Write ${o.count} multiple-choice questions to help me study my material.`,
          `- Difficulty: ${DIFFICULTY[o.difficulty]}`,
          `- Write the questions, options and explanations in ${language}.`,
          "- Cover the important ideas from the whole material, not just the beginning.",
          "- Each question has 4 options (A to D) and exactly ONE correct answer. Wrong options must be believable.",
          "- Spread the correct answers across A, B, C and D.",
        ]
  return [
    "You are helping me make a multiple-choice quiz for studying.",
    "",
    ...task,
    "- For every question give the correct letter and a short explanation (1–2 sentences) of why it is right.",
    "",
    materialSection(o.notes),
    "",
    "OUTPUT FORMAT (very important: my app reads this format)",
    ...formatRules('"A)", "Answer:", "Explanation:"'),
    "",
    "1. What is the capital of France?",
    "A) Berlin",
    "B) Paris",
    "C) Rome",
    "D) Madrid",
    "Answer: B",
    "Explanation: Paris has been the capital of France for centuries.",
    "",
    "2. Next question…",
    "",
    batchRules(o.mode === "convert" ? "every single question" : `all ${o.count} questions`),
  ].join("\n")
}

function readingPrompt(o: PromptOptions, language: string): string {
  const task =
    o.mode === "convert"
      ? [
          "TASK",
          "My material already contains reading passages with questions. Copy EVERY passage and EVERY question into the format below, in the original order.",
          "- Keep the original wording. If the material marks the answers, use them; if not, work out the correct answers.",
        ]
      : [
          "TASK",
          `Make a reading exercise with ${o.count} questions in total.`,
          `- Difficulty: ${DIFFICULTY[o.difficulty]}`,
          `- Write everything in ${language}.`,
          "- If my material is already a reading text, use it as the passage (you may shorten it). Otherwise write a passage of 150–300 words based on it. Use more passages if the material is long.",
          "- About half the questions are fill-in-the-blank: in the passage, replace an important word or short phrase with [blank], repeat that sentence (with [blank]) as the question, and give the missing word as the answer. Put every blank answer, plus 2 extra wrong words, in the Word bank.",
          "- The other questions are multiple choice about the passage, with 4 options (A to D) and exactly ONE correct answer.",
        ]
  return [
    "You are helping me make a reading comprehension exercise for studying.",
    "",
    ...task,
    "",
    materialSection(o.notes),
    "",
    "OUTPUT FORMAT (very important: my app reads this format)",
    ...formatRules('"Title:", "Passage:", "Word bank:", "Questions:", "A)", "Answer:", "Explanation:"'),
    '- Start each passage with "Title:". Use [blank] (with square brackets) for every gap.',
    "",
    "Title: The Water Cycle",
    "Passage:",
    "Water moves between the sea, the air and the land. The sun heats the sea, and water turns into vapour through [blank]. High in the sky, the vapour cools and forms clouds.",
    "",
    "When the drops in the clouds get heavy, they fall as rain.",
    "Word bank: evaporation | condensation | freezing",
    "Questions:",
    "1. The sun heats the sea, and water turns into vapour through [blank].",
    "Answer: evaporation",
    "",
    "2. What makes the drops fall from the clouds?",
    "A) The wind",
    "B) They get heavy",
    "C) The sun",
    "D) The cold",
    "Answer: B",
    "Explanation: The passage says the drops fall when they get heavy.",
    "",
    batchRules(o.mode === "convert" ? "every passage and every question" : `all ${o.count} questions`),
  ].join("\n")
}

function listeningPrompt(o: PromptOptions, language: string): string {
  const task =
    o.mode === "convert"
      ? [
          "TASK",
          "My material is a vocabulary list. Copy EVERY word or phrase into the format below, in the original order.",
          `- If the meaning is missing, add a short one in ${language}.`,
        ]
      : [
          "TASK",
          `Pick the ${o.count} most useful words or short phrases from my material for listening and spelling practice.`,
          `- Difficulty: ${DIFFICULTY[o.difficulty]}`,
          `- Write each meaning in ${language}.`,
        ]
  return [
    "You are helping me make vocabulary flashcards. My app reads each word aloud, I write what I hear, then I see the meaning.",
    "",
    ...task,
    "- Keep each word in its original language and spelling (do not translate the word itself).",
    "- Give a short meaning (Answer) and a short example sentence (Tip).",
    "",
    materialSection(o.notes),
    "",
    "OUTPUT FORMAT (very important: my app reads this format)",
    ...formatRules('"Word:", "Answer:", "Tip:"'),
    "",
    "1. Word: benevolent",
    "Answer: kind and wanting to help others",
    "Tip: The benevolent teacher stayed late to help her students.",
    "",
    "2. Word: …",
    "",
    batchRules(o.mode === "convert" ? "every single word" : `all ${o.count} words`),
  ].join("\n")
}

/** The full prompt for the user's choices. */
export function buildPrompt(o: PromptOptions): string {
  const options = { ...o, count: clampCount(o.count) }
  const language = LANGUAGE[o.language]
  if (o.kind === "reading") return readingPrompt(options, language)
  if (o.kind === "listening") return listeningPrompt(options, language)
  return mcqPrompt(options, language)
}

/** Links to open an AI chat in a new tab. Plain links: the user pastes the prompt. */
export const AI_LINKS = [
  { id: "chatgpt", name: "ChatGPT", href: "https://chatgpt.com/" },
  { id: "claude", name: "Claude", href: "https://claude.ai/new" },
  { id: "gemini", name: "Gemini", href: "https://gemini.google.com/app" },
] as const
