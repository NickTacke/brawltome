export function asError(error: unknown, description: string): Error {
  if (error instanceof Error) {
    return error
  }

  return new Error(description, { cause: error })
}
