import type { ValidationResult } from "./listening-validation"
import { validateListeningQuestions } from "./listening-validation"
import { sanitizeParsedJSON } from "./utils"
import { createTranslator, type TFunction } from "./i18n/translate"

export async function parseListeningJSONFile(
  file: File,
  t: TFunction = createTranslator("en")
): Promise<ValidationResult> {
  try {
    const text = await file.text()
    const data = JSON.parse(text)
    const sanitizedData = sanitizeParsedJSON(data)
    return validateListeningQuestions(sanitizedData, t)
  } catch (error) {
    if (error instanceof SyntaxError) {
      return {
        isValid: false,
        errors: [{ questionIndex: -1, field: "file", message: t("listeningValidation.jsonParseError", { error: error.message }) }],
      }
    }
    return {
      isValid: false,
      errors: [{ questionIndex: -1, field: "file", message: t("listeningValidation.readFailed") }],
    }
  }
}

export function exportListeningToJSON(questions: any[], filename = "Audio Flashcard.json") {
  // Strip out internal IDs before exporting
  const exportData = questions.map((q) => {
    const { id, ...rest } = q
    return rest
  })

  const dataStr = JSON.stringify(exportData, null, 2)
  const dataBlob = new Blob([dataStr], { type: "application/json" })
  const url = URL.createObjectURL(dataBlob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
