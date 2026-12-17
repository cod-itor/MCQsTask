import { en, type MessageKey } from "@/messages/en"
import { km } from "@/messages/km"
import type { Locale } from "./config"

export type { MessageKey }

export type TranslateVars = Record<string, string | number>

/**
 * Translates a key. Works the same on the server and in the browser.
 * - `{name}` placeholders are replaced from `vars`.
 * - "one|other" messages pick a form from `vars.count` (English plurals; Khmer
 *   messages simply have no "|").
 */
export type TFunction = (key: MessageKey, vars?: TranslateVars) => string

const DICTIONARIES: Record<Locale, Record<MessageKey, string>> = { en, km }

export function formatMessage(message: string, vars?: TranslateVars): string {
  let text = message
  if (vars && typeof vars.count === "number" && text.includes("|")) {
    const [one, other] = text.split("|")
    text = vars.count === 1 ? one : (other ?? one)
  }
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  )
}

export function translate(locale: Locale, key: MessageKey, vars?: TranslateVars): string {
  const message = DICTIONARIES[locale]?.[key] ?? en[key] ?? key
  return formatMessage(message, vars)
}

export function createTranslator(locale: Locale): TFunction {
  return (key, vars) => translate(locale, key, vars)
}

/** True when the string is a dictionary key (for messages that may be a key or plain text). */
export function isMessageKey(value: unknown): value is MessageKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(en, value)
}

/** Translates a key, or returns the text unchanged when it isn't a key (e.g. a server error). */
export function translateMaybe(t: TFunction, value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  return isMessageKey(value) ? t(value) : value
}
