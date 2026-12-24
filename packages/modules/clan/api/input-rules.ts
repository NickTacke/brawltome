import type { InputRules } from '@brawltome/api-keys'
import type { guildInputSchema, guildsInputSchema } from '@brawltome/contracts'
import { clanBoardOrderSchema, lastGuildsPage, maxGuildsPerPage } from '@brawltome/contracts'

type InputField = keyof (typeof guildInputSchema)['shape'] | keyof (typeof guildsInputSchema)['shape']

export const inputRules: InputRules<InputField> = {
  id: 'id has to be a guild id: a whole number from 1',
  order: `order has to be one of ${clanBoardOrderSchema.options.join(', ')}`,
  page: `page has to be a whole number from 1 to ${lastGuildsPage}`,
  perPage: `perPage has to be a whole number from 1 to ${maxGuildsPerPage}`,
}
