import type { ValidationResult } from "./mcq-validation"
import { validateMCQs } from "./mcq-validation"
import { sanitizeParsedJSON } from "./utils"
import { createTranslator, type TFunction } from "./i18n/translate"

export async function parseJSONFile(file: File, t: TFunction = createTranslator("en")): Promise<ValidationResult> {
  try {
    const text = await file.text()
    const data = JSON.parse(text)
    const sanitizedData = sanitizeParsedJSON(data)
    // Imports may give the answer as the option text (see "How to import").
    return validateMCQs(sanitizedData, { allowAnswerText: true }, t)
  } catch (error) {
    if (error instanceof SyntaxError) {
      return {
        isValid: false,
        errors: [{ mcqIndex: -1, field: "file", message: t("mcqValidation.parseError", { message: error.message }) }],
      }
    }
    return {
      isValid: false,
      errors: [{ mcqIndex: -1, field: "file", message: t("mcqValidation.readFailed") }],
    }
  }
}

export function exportMCQsToJSON(mcqs: any[], filename = "mcqs.json") {
  const dataStr = JSON.stringify(mcqs, null, 2)
  const dataBlob = new Blob([dataStr], { type: "application/json" })
  const url = URL.createObjectURL(dataBlob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
