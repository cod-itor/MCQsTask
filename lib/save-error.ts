/** A save the server refused for a reason the user can fix; `message` says what to fix. */
export class SaveValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "SaveValidationError"
  }
}

/** The message to show for a failed save: the server's specific reason, else the fallback. */
export function saveErrorMessage(error: unknown, fallback: string): string {
  return error instanceof SaveValidationError ? error.message : fallback
}
