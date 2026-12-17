import type { ReadingValidationResult } from "./reading-validation"
import { validateReadingPassages } from "./reading-validation"
import { sanitizeParsedJSON } from "./utils"
import { createTranslator, type TFunction } from "./i18n/translate"

export async function parseReadingJSONFile(
  file: File,
  t: TFunction = createTranslator("en")
): Promise<ReadingValidationResult> {
  try {
    const text = await file.text()
    const data = JSON.parse(text)
    const sanitizedData = sanitizeParsedJSON(data)
    // Imports may use the "How to import" format (title, q, no ids).
    return validateReadingPassages(sanitizedData, { allowImportAliases: true }, t)
  } catch (error) {
    if (error instanceof SyntaxError) {
      return {
        isValid: false,
        errors: [{ passageIndex: -1, field: "file", message: t("readingValidation.jsonParseError", { error: error.message }) }],
      }
    }
    return {
      isValid: false,
      errors: [{ passageIndex: -1, field: "file", message: t("readingValidation.readFailed") }],
    }
  }
}

export function exportReadingToJSON(passages: any[], filename = "reading-passages.json") {
  const dataStr = JSON.stringify(passages, null, 2)
  const dataBlob = new Blob([dataStr], { type: "application/json" })
  const url = URL.createObjectURL(dataBlob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
