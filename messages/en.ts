/**
 * English interface strings (the source language).
 *
 * Keys are "area.name". Each area lives in messages/en/<area>.ts with its Khmer twin in
 * messages/km/<area>.ts. Placeholders: {name}. Plurals: "one|other" picked by {count}.
 * User content (questions, subject and set names) is never translated.
 */
import { common } from "./en/common"
import { exam } from "./en/exam"
import { practice } from "./en/practice"
import { auth } from "./en/auth"
import { dashboard } from "./en/dashboard"
import { rlEditor } from "./en/rlEditor"
import { mcqEditor } from "./en/mcqEditor"
import { landing } from "./en/landing"
import { progress } from "./en/progress"
import { review } from "./en/review"
import { share } from "./en/share"
import { save } from "./en/save"
import { workspace } from "./en/workspace"
import { aiImport } from "./en/aiImport"

export const en = {
  ...common,
  ...exam,
  ...practice,
  ...auth,
  ...dashboard,
  ...rlEditor,
  ...mcqEditor,
  ...landing,
  ...progress,
  ...review,
  ...share,
  ...save,
  ...workspace,
  ...aiImport,
}

export type MessageKey = keyof typeof en
