/**
 * Khmer interface strings (ខ្មែរ).
 *
 * NOTE: Drafted for natural, everyday Khmer (not word-for-word). A native Khmer
 * speaker should review every message before release.
 *
 * Every key in messages/en.ts must exist here (TypeScript and tests/i18n-keys.test.ts
 * both check it). Placeholders such as {name} must be kept as they are.
 */
import type { MessageKey } from "./en"
import { common } from "./km/common"
import { exam } from "./km/exam"
import { practice } from "./km/practice"
import { auth } from "./km/auth"
import { dashboard } from "./km/dashboard"
import { rlEditor } from "./km/rlEditor"
import { mcqEditor } from "./km/mcqEditor"
import { landing } from "./km/landing"
import { progress } from "./km/progress"
import { review } from "./km/review"
import { share } from "./km/share"
import { save } from "./km/save"
import { workspace } from "./km/workspace"
import { aiImport } from "./km/aiImport"

export const km: Record<MessageKey, string> = {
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
