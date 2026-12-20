// a thrown non-Error becomes the cause of a new Error, so whatever is rethrown later is an Error
export function asError(error: unknown, description: string): Error {
  if (error instanceof Error) {
    return error
  }

  return new Error(description, { cause: error })
}
