// Shapes shared by the forgiving importers in lib/import.
// Parsers never throw: they return what they could read plus problem codes the
// preview translates (see messages/en/aiImport.ts, "aiImport.problem.*" and "aiImport.warn.*").

export type ImportKind = "mcq" | "reading" | "listening"

/** Why one item can't be imported yet. Shown inline on the item's card. */
export type ProblemCode =
  | "noQuestion" // MCQ / reading question without text
  | "fewOptions" // MCQ with fewer than 2 options
  | "noAnswer" // no correct answer marked
  | "answerUnmatched" // an answer was given but matches no option
  | "noPassage" // reading passage without text
  | "noQuestions" // reading passage without questions
  | "noWord" // listening card without a word
  | "multipleAnswers" // "Answer: A, C": the app keeps one correct answer; the user picks it
  | "ambiguousMarks" // formatting (bold, ✓…) marks more than one option

export interface Problem {
  code: ProblemCode
  /** 0-based question index inside a reading passage, when the problem is on a question. */
  question?: number
  /** The answer text the AI gave (for answerUnmatched / multipleAnswers). */
  answer?: string
}

/** Notes about the whole paste. */
export type WarningCode =
  | "empty" // nothing pasted
  | "nothingFound" // text pasted but no items recognised
  | "jsonRepaired" // JSON had to be fixed (quotes, commas…) before it could be read
  | "looksLikeMcq" // pasted MCQs into reading/listening
  | "looksLikeReading" // pasted reading passages into MCQ/listening
  | "looksLikeListening" // pasted word cards into MCQ/reading

/** Things worth knowing about an item that don't stop it from being imported. */
export type DraftNote =
  | "needsPicture" // mentions a figure, table or picture that can't come along
  | "sharedStem" // a case description shared by several questions was added to it
  | "keepOrder" // has "All of the above"-type options (they stay in place when options are mixed)
  | "trueFalse" // a True/False question turned into two options

/** An item that isn't multiple choice (essay, matching, fill-in), left out of an MCQ import. */
export interface SkippedItem {
  number?: number
  text: string
}

export interface McqDraft {
  /** The number the AI or document gave the question ("12." → 12), when there was one. */
  number?: number
  q: string
  opts: string[]
  /** 0-based index of the correct option, or null when none is known yet. */
  answer: number | null
  explanation?: string
  easy?: string
  keywords?: string
  memory?: string
  problems: Problem[]
  notes?: DraftNote[]
}

export interface ReadingQuestionDraft {
  number?: number
  text: string
  options?: string[]
  /** The correct answer as text (reading stores answers as text), or null. */
  answer: string | null
  easy?: string
  keywords?: string
  memory?: string
}

export interface ReadingDraft {
  title: string
  content: string
  wordBank?: string[]
  questions: ReadingQuestionDraft[]
  problems: Problem[]
}

export interface ListeningDraft {
  /** The number given to the card, when there was one. */
  number?: number
  q: string
  a?: string
  easy?: string
  keywords?: string
  memory?: string
  problems: Problem[]
}

export interface DraftByKind {
  mcq: McqDraft
  reading: ReadingDraft
  listening: ListeningDraft
}

export type AnyDraft = McqDraft | ReadingDraft | ListeningDraft

export interface ParseResult<T> {
  items: T[]
  warnings: WarningCode[]
  /** How the paste was read. */
  format: "json" | "text" | "none"
  /** Items that aren't multiple choice, left out (MCQ imports only). */
  skipped?: SkippedItem[]
}

/** Numbering problems across one or more pastes ("51–60 missing", "12 appears twice"). */
export interface NumberingReport {
  /** Missing ranges, inclusive: [[51, 60], [75, 75]]. */
  gaps: [number, number][]
  /** Numbers that appear more than once. */
  duplicates: number[]
  /** Highest number seen. */
  highest: number
}
