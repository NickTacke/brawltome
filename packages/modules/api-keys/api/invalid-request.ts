import { ORPCError, ValidationError } from '@orpc/server'

// what each field of an endpoint's input takes, such as "page has to be a whole number from 1 to 500"
export type InputRules<Field extends string = string> = Readonly<Record<Field, string>>

// what was wrong with a request oRPC refused for its input, null for any other error
export function invalidRequestMessage(error: unknown, inputRules: InputRules): string | null {
  if (!(error instanceof ORPCError) || error.code !== 'BAD_REQUEST' || !(error.cause instanceof ValidationError)) {
    return null
  }

  const ruleOf = new Map(Object.entries(inputRules))

  const rules = error.cause.issues
    .map((issue) => ruleOf.get(String(issue.path?.[0])))
    .filter((rule) => rule !== undefined)

  return rules.length === 0 ? error.message : [...new Set(rules)].join('. ')
}
