export function toError(error: unknown, what: string): Error {
  return error instanceof Error ? error : new Error(`${what}: ${String(error)}`)
}

// reports through onError, or as an uncaught error when the page passes none, so a broken adapter is never silent
export function reportError(onError: ((error: Error) => void) | undefined, error: Error): void {
  if (onError) {
    onError(error)

    return
  }

  globalThis.reportError(error)
}
