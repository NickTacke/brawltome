import type { RankedLaddersContract } from '@brawltome/contracts'
import type { FilterOption } from '../FilterSelect'
import { formatGrouped } from '../player/player-format'
import { regionOptions } from '../regions'
import type { RegionLadder } from './ladder'
import { ladderOf, sum } from './ladder'

export type Ladders = Pick<NonNullable<RankedLaddersContract>, 'season' | 'startsAt'> & { ladders: RegionLadder[] }
export type RankedRegion = Ladders['ladders'][number]['region']
export type RegionChoice = RankedRegion | 'all'

export type RegionOption = FilterOption<RegionChoice> & { players: number }

// the regions with the most ranked players first, all of them together in front
export function regionsBySize(ladders: Ladders): RegionOption[] {
  return regionOptions
    .map((option) => ({ ...option, players: sum(ladderOf(ladders, '1v1', option.value).players) }))
    .sort((left, right) => right.players - left.players)
    .map((option) => ({ ...option, detail: formatGrouped(option.players) }))
}
