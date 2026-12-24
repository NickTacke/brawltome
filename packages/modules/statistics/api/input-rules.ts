import type { InputRules } from '@brawltome/api-keys'
import type { legendPlayersInputSchema } from '@brawltome/contracts'
import { lastLegendPlayersPage } from '@brawltome/contracts'
import { rankedRegions } from '@brawltome/game-data/ranked'

export const inputRules: InputRules<keyof (typeof legendPlayersInputSchema)['shape']> = {
  legend: 'legend has to be the name or id of a legend, like ada or 14',
  region: `region has to be all or one of ${rankedRegions.join(', ')}`,
  page: `page has to be a whole number from 1 to ${lastLegendPlayersPage}`,
}
