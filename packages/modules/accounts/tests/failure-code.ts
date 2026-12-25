import { ORPCError } from '@orpc/server'

// the code a procedure call failed with
export async function failureCode(work: Promise<unknown>): Promise<string> {
  try {
    await work
  } catch (error) {
    if (error instanceof ORPCError) {
      return error.code
    }

    throw error
  }

  throw new Error('expected the call to fail')
}
