/**
 * Where an editor's Back button goes: the files page when the editor was opened from
 * there, otherwise the dashboard. Kept for this tab only.
 */
const KEY = "fastimq:editor-return"

export function setEditorReturn(path: "/library" | null) {
  try {
    if (path) sessionStorage.setItem(KEY, path)
    else sessionStorage.removeItem(KEY)
  } catch {
    // Storage blocked: Back goes to the dashboard.
  }
}

export function editorReturnPath(): string {
  try {
    return sessionStorage.getItem(KEY) === "/library" ? "/library" : "/mcqs"
  } catch {
    return "/mcqs"
  }
}
