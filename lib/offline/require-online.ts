/** Thrown before a save is attempted without a connection; its message is user-facing. */
export class OfflineError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "OfflineError"
  }
}

/**
 * Wraps a server action so it fails fast with a clear message when the browser
 * is offline (instead of a generic network error after a timeout).
 */
export function requireOnline<A extends unknown[], R>(
  action: (...args: A) => Promise<R>,
  message: () => string
): (...args: A) => Promise<R> {
  return (...args: A) => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return Promise.reject(new OfflineError(message()))
    }
    return action(...args)
  }
}
