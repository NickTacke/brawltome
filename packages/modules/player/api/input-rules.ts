import type { InputRules } from '@brawltome/api-keys'
import type {
  ladderInputSchema,
  playerHistoryInputSchema,
  playerInputSchema,
  playerSearchInputSchema,
  playersInputSchema,
} from '@brawltome/contracts'
import { rankedRegions } from '@brawltome/game-data/ranked'
import type { z } from 'zod'

type InputSchemas =
  | typeof playerInputSchema
  | typeof playersInputSchema
  | typeof playerSearchInputSchema
  | typeof playerHistoryInputSchema
  | typeof ladderInputSchema

type KeysOfEach<Input> = Input extends unknown ? keyof Input : never
type InputField = KeysOfEach<z.input<InputSchemas>>

export const inputRules: InputRules<InputField> = {
  id: 'id has to be a Brawlhalla id, like 58996266',
  ids: 'ids has to be 1 to 100 Brawlhalla ids with commas between them, like 58996266,2752696',
  query: 'query has to be 2 to 100 characters',
  season: 'season has to be a whole number, 40 or later',
  since: 'since has to be an ISO time, like 2026-12-23T20:15:00Z',
  mode: 'mode has to be 1v1, 2v2 or solo2v2',
  region: `region has to be all or one of ${rankedRegions.join(', ')}`,
}
