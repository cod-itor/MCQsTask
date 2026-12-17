import type { ReadingPassage, ReadingQuestion } from "./types"
import { createTranslator, type TFunction } from "./i18n/translate"

export interface ReadingValidationError {
  passageIndex: number
  questionIndex?: number
  field: string
  message: string
}

export interface ReadingValidationResult {
  isValid: boolean
  errors: ReadingValidationError[]
  passages?: ReadingPassage[]
}

export interface ValidateReadingOptions {
  /**
   * Also accept the format shown in "How to import" ("title" instead of "header",
   * "q" instead of "text", missing question ids). Used for file imports only;
   * the result is normalised, so saved data always has header/text/id.
   */
  allowImportAliases?: boolean
}

export function validateReadingPassages(
  data: any[],
  { allowImportAliases = false }: ValidateReadingOptions = {},
  t: TFunction = createTranslator("en")
): ReadingValidationResult {
  const errors: ReadingValidationError[] = []
  const passages: ReadingPassage[] = []

  if (!Array.isArray(data)) {
    return {
      isValid: false,
      errors: [{ passageIndex: -1, field: "root", message: t("readingValidation.notArray") }],
    }
  }

  if (data.length === 0) {
    return {
      isValid: false,
      errors: [{ passageIndex: -1, field: "root", message: t("readingValidation.empty") }],
    }
  }

  data.forEach((item: any, index: number) => {
    const header = item.header || (allowImportAliases ? item.title : undefined)
    if (!header || !item.content || !Array.isArray(item.questions)) {
      errors.push({
        passageIndex: index,
        field: "passage",
        message: allowImportAliases
          ? t("readingValidation.passageMissingFieldsImport")
          : t("readingValidation.passageMissingFields"),
      })
      return
    }

    const questions: ReadingQuestion[] = []
    const usedIds = new Set<string>()

    item.questions.forEach((q: any, qIndex: number) => {
      const text = q.text || (allowImportAliases ? q.q || q.question : undefined)
      const hasId = q.id !== undefined && q.id !== null && q.id !== ""
      if (!text || !q.answer || (!hasId && !allowImportAliases)) {
        errors.push({
          passageIndex: index,
          questionIndex: qIndex,
          field: "question",
          message: allowImportAliases
            ? t("readingValidation.questionMissingFieldsImport")
            : t("readingValidation.questionMissingFields"),
        })
      } else {
        let id = hasId ? String(q.id) : `q${qIndex + 1}`
        if (allowImportAliases) {
          // Imported question ids must be unique within a passage.
          while (usedIds.has(id)) id = `${id}-${qIndex + 1}`
        }
        usedIds.add(id)
        questions.push({
          id,
          text,
          answer: q.answer,
          options: q.options && Array.isArray(q.options) ? q.options : undefined,
          ...((q.easy && { easy: q.easy }) || {}),
          ...((q.keywords && { keywords: q.keywords }) || {}),
          ...((q.memory && { memory: q.memory }) || {})
        })
      }
    })

    if (!errors.some((e) => e.passageIndex === index)) {
      passages.push({
        id: item.id || `reading-${Date.now()}-${Math.random()}`,
        header,
        content: item.content,
        questions: questions,
        globalOptions: item.globalOptions && Array.isArray(item.globalOptions) ? item.globalOptions : undefined,
      })
    }
  })

  return {
    isValid: errors.length === 0,
    errors,
    passages: errors.length === 0 ? passages : undefined,
  }
}
