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

/** Finds the option index for an answer given as option text, or -1. */
function findAnswerIndex(options: unknown[], answerText: string): number {
  const exact = options.findIndex((opt) => opt === answerText)
  if (exact !== -1) return exact
  const wanted = normalizeText(answerText)
  return options.findIndex((opt) => normalizeText(opt) === wanted)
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
    const options = item.opts || item.options
    let correctAnswer = item.answer !== undefined ? item.answer : item.correctAnswer

    if (allowAnswerText && typeof correctAnswer === "string" && Array.isArray(options)) {
      const answerIndex = findAnswerIndex(options, correctAnswer)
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
