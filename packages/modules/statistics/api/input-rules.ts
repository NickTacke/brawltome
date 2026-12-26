import type { InputRules } from '@brawltome/api-keys'
import type { legendPlayersInputSchema, playerLegendPlacesInputSchema } from '@brawltome/contracts'
import { lastLegendPlayersPage } from '@brawltome/contracts'
import { rankedRegions } from '@brawltome/game-data/ranked'

type InputField = keyof (typeof legendPlayersInputSchema & typeof playerLegendPlacesInputSchema)['shape']

export const inputRules: InputRules<InputField> = {
  id: 'id has to be a Brawlhalla id, like 58996266',
  legend: 'legend has to be the name or id of a legend, like ada or 14',
  region: `region has to be all or one of ${rankedRegions.join(', ')}`,
  page: `page has to be a whole number from 1 to ${lastLegendPlayersPage}`,
}
