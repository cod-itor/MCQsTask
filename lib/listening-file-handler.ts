import type { ValidationResult } from "./listening-validation"
import { validateListeningQuestions } from "./listening-validation"
import { sanitizeParsedJSON } from "./utils"
import { IMAGE_KEYS, replaceImageValues, storagePathFromUrl } from "./image-storage"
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

/** Downloads an image as a data URL, or null if it can't be read. */
async function toDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    const blob = await response.blob()
    return await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

/**
 * Exports the words as a self-contained JSON file: images kept in Storage are
 * embedded as data URLs, so the file still works if the originals are gone.
 * Ids are kept so progress survives a re-import. If an image can't be fetched,
 * its URL is kept instead.
 */
export async function exportListeningToJSON(questions: any[], filename = "Audio Flashcard.json") {
  const urls = new Set<string>()
  for (const q of questions) {
    for (const key of IMAGE_KEYS) {
      if (storagePathFromUrl(q?.[key])) urls.add(q[key])
    }
  }
  const embedded = new Map<string, string>()
  await Promise.all(
    [...urls].map(async (url) => {
      const dataUrl = await toDataUrl(url)
      if (dataUrl) embedded.set(url, dataUrl)
    })
  )
  const exportData = replaceImageValues(questions, embedded)

  const dataStr = JSON.stringify(exportData, null, 2)
  const dataBlob = new Blob([dataStr], { type: "application/json" })
  const url = URL.createObjectURL(dataBlob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
