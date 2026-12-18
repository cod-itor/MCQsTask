import type { MCQ } from "./types"
import { idOrNew } from "./question-ids"
import { createTranslator, type TFunction } from "./i18n/translate"

export interface ValidationError {
  mcqIndex: number
  field: string
  message: string
}

export interface ValidationResult {
  isValid: boolean
  errors: ValidationError[]
  mcqs?: MCQ[]
}

export interface ValidateMCQsOptions {
  /**
   * Also accept the answer as the text of the correct option (the format shown in
   * "How to import"). Used for file imports only; saved data always uses an index.
   */
  allowAnswerText?: boolean
}

const normalizeText = (value: unknown) =>
  typeof value === "string" ? value.trim().toLowerCase() : ""

/**
 * Finds the option index for an answer given as option text, or -1.
 * `labels` are the option keys when options came as an object ({ "A": "…" }).
 */
function findAnswerIndex(options: unknown[], answerText: string, labels?: string[]): number {
  const exact = options.findIndex((opt) => opt === answerText)
  if (exact !== -1) return exact
  const wanted = normalizeText(answerText)
  const byText = options.findIndex((opt) => normalizeText(opt) === wanted)
  if (byText !== -1) return byText
  // An option letter: "C", "c", "C)", "(C)", "C.", "Option C".
  const letter = answerText.trim().match(/^(?:option\s+)?\(?([a-z])[).:]?$/i)?.[1]?.toUpperCase()
  if (!letter) return -1
  if (labels) return labels.findIndex((label) => label.trim().toUpperCase() === letter)
  const index = letter.charCodeAt(0) - 65
  return index < options.length ? index : -1
}

/**
 * Options given as an object keyed by letter or number ({ "A": "Scolex", "B": "Neck" }),
 * a common AI and quiz-export format. Returns the options in label order, or null.
 */
function optionsFromObject(value: unknown): { options: unknown[]; labels: string[] } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const labels = Object.keys(value).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  if (labels.length === 0) return null
  return { options: labels.map((label) => (value as Record<string, unknown>)[label]), labels }
}

/**
 * Validates MCQs with strict rules
 * - Correct answer must exist in options array
 * - Correct answer must be 0-based index (or the option text, when allowAnswerText is set)
 * - All required fields must be present
 */
export function validateMCQs(
  data: any[],
  { allowAnswerText = false }: ValidateMCQsOptions = {},
  t: TFunction = createTranslator("en")
): ValidationResult {
  const errors: ValidationError[] = []
  const mcqs: MCQ[] = []

  if (!Array.isArray(data)) {
    return {
      isValid: false,
      errors: [{ mcqIndex: -1, field: "root", message: t("mcqValidation.notArray") }],
    }
  }

  if (data.length === 0) {
    return {
      isValid: false,
      errors: [{ mcqIndex: -1, field: "root", message: t("mcqValidation.empty") }],
    }
  }

  data.forEach((item: any, index: number) => {
    const question = item.q || item.question
    let options = item.opts || item.options
    let optionLabels: string[] | undefined
    if (allowAnswerText) {
      const fromObject = optionsFromObject(options)
      if (fromObject) {
        options = fromObject.options
        optionLabels = fromObject.labels
      }
    }
    let correctAnswer = item.answer !== undefined ? item.answer : item.correctAnswer

    if (allowAnswerText && typeof correctAnswer === "string" && Array.isArray(options)) {
      const answerIndex = findAnswerIndex(options, correctAnswer, optionLabels)
      if (answerIndex === -1) {
        errors.push({
          mcqIndex: index,
          field: "answer",
          message: t("mcqValidation.answerNoMatch", { answer: correctAnswer }),
        })
        return
      }
      correctAnswer = answerIndex
    }

    // Check required fields
    if (!question) {
      errors.push({
        mcqIndex: index,
        field: "q",
        message: t("mcqValidation.questionRequired"),
      })
    }

    if (!options) {
      errors.push({
        mcqIndex: index,
        field: "opts",
        message: t("mcqValidation.optionsRequired"),
      })
    } else if (!Array.isArray(options)) {
      errors.push({
        mcqIndex: index,
        field: "opts",
        message: t("mcqValidation.optionsNotArray"),
      })
    } else if (options.length < 2) {
      errors.push({
        mcqIndex: index,
        field: "opts",
        message: t("mcqValidation.minOptions"),
      })
    }

    if (correctAnswer === undefined) {
      errors.push({
        mcqIndex: index,
        field: "answer",
        message: t("mcqValidation.answerRequired"),
      })
    } else if (!Number.isInteger(correctAnswer)) {
      errors.push({
        mcqIndex: index,
        field: "answer",
        message: t("mcqValidation.answerNotInteger"),
      })
    } else if (options && Array.isArray(options)) {
      if (correctAnswer < 0 || correctAnswer >= options.length) {
        errors.push({
          mcqIndex: index,
          field: "answer",
          message: t("mcqValidation.answerOutOfRange", { answer: correctAnswer, max: options.length - 1 }),
        })
      }
    }

    // If no errors for this MCQ, add it to the array
    if (!errors.some((e) => e.mcqIndex === index)) {
      mcqs.push({
        // Keep the question's own id so progress and review survive a re-import.
        id: idOrNew(item.id),
        q: question,
        opts: options,
        answer: correctAnswer,
        explanation: item.explanation || "",
        // Optional study tips: keep them when present.
        ...(item.easy ? { easy: item.easy } : {}),
        ...(item.keywords ? { keywords: item.keywords } : {}),
        ...(item.memory ? { memory: item.memory } : {}),
      })
    }
  })

  return {
    isValid: errors.length === 0,
    errors,
    mcqs: errors.length === 0 ? mcqs : undefined,
  }
}

/**
 * Converts user-friendly 1-based index to internal 0-based index
 */
export function convertUserIndexToInternal(userIndex: number): number {
  return userIndex - 1
}

/**
 * Converts internal 0-based index to user-friendly 1-based index
 */
export function convertInternalIndexToUser(internalIndex: number): number {
  return internalIndex + 1
}
