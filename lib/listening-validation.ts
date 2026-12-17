import type { ListeningQuestion } from "./types"
import { idOrNew } from "./question-ids"
import { createTranslator, type TFunction } from "./i18n/translate"

export interface ValidationError {
  questionIndex: number
  field: string
  message: string
}

export interface ValidationResult {
  isValid: boolean
  errors: ValidationError[]
  questions?: ListeningQuestion[]
}

/**
 * Validates Listening JSON format
 */
export function validateListeningQuestions(
  data: any[],
  t: TFunction = createTranslator("en")
): ValidationResult {
  const errors: ValidationError[] = []
  const questions: ListeningQuestion[] = []

  if (!Array.isArray(data)) {
    return {
      isValid: false,
      errors: [{ questionIndex: -1, field: "root", message: t("listeningValidation.notArray") }],
    }
  }

  if (data.length === 0) {
    return {
      isValid: false,
      errors: [{ questionIndex: -1, field: "root", message: t("listeningValidation.empty") }],
    }
  }

  data.forEach((item: any, index: number) => {
    const word = item.q || item.word || item.question

    if (!word) {
      errors.push({
        questionIndex: index,
        field: "q",
        message: t("listeningValidation.wordRequired"),
      })
    }

    // Reject MCQs to prevent cross-import
    if (item.opts || item.options) {
      errors.push({
        questionIndex: index,
        field: "root",
        message: t("listeningValidation.mcqFile"),
      })
    }

    if (item.header || item.content) {
      errors.push({
        questionIndex: index,
        field: "root",
        message: t("listeningValidation.readingFile"),
      })
    }

    const answer = item.a || item.answer
    const imageUrl = item.imageUrl || item.image

    if (!errors.some((e) => e.questionIndex === index)) {
      questions.push({
        // Keep the word's own id so progress survives a re-import.
        id: idOrNew(item.id),
        q: word,
        ...(answer && { a: answer }),
        ...(imageUrl && { imageUrl }),
        // Keep the uncropped original (used for re-cropping) and the study tips.
        ...(item.originalImageUrl && { originalImageUrl: item.originalImageUrl }),
        ...(item.easy && { easy: item.easy }),
        ...(item.keywords && { keywords: item.keywords }),
        ...(item.memory && { memory: item.memory }),
      })
    }
  })

  return {
    isValid: errors.length === 0,
    errors,
    questions: errors.length === 0 ? questions : undefined,
  }
}
