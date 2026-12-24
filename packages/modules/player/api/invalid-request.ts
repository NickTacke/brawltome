import type {
  ladderInputSchema,
  playerHistoryInputSchema,
  playerInputSchema,
  playerSearchInputSchema,
  playersInputSchema,
} from '@brawltome/contracts'
import { rankedRegions } from '@brawltome/game-data/ranked'
import { ORPCError, ValidationError } from '@orpc/server'
import type { z } from 'zod'

type InputSchemas =
  | typeof playerInputSchema
  | typeof playersInputSchema
  | typeof playerSearchInputSchema
  | typeof playerHistoryInputSchema
  | typeof ladderInputSchema

type KeysOfEach<Input> = Input extends unknown ? keyof Input : never
type InputField = KeysOfEach<z.input<InputSchemas>>

const inputRules: Record<InputField, string> = {
  id: 'id has to be a Brawlhalla id, like 58996266',
  ids: 'ids has to be 1 to 100 Brawlhalla ids with commas between them, like 58996266,2752696',
  query: 'query has to be 2 to 100 characters',
  season: 'season has to be a whole number, 40 or later',
  since: 'since has to be an ISO time, like 2026-12-23T20:15:00Z',
  mode: 'mode has to be 1v1, 2v2 or solo2v2',
  region: `region has to be all or one of ${rankedRegions.join(', ')}`,
}

function isInputField(field: unknown): field is InputField {
  return typeof field === 'string' && field in inputRules
}

// what was wrong with a request oRPC refused for its input, null for any other error
export function invalidRequestMessage(error: unknown): string | null {
  if (!(error instanceof ORPCError) || error.code !== 'BAD_REQUEST' || !(error.cause instanceof ValidationError)) {
    return null
  }

  const fields = new Set(error.cause.issues.map((issue) => issue.path?.[0]).filter(isInputField))

  return fields.size === 0 ? error.message : [...fields].map((field) => inputRules[field]).join('. ')
}
