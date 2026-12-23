import type { DiscoveryPlayerHitContract } from '@brawltome/contracts'
import { typedPlayerId } from '../search/search-keys'
import type { PinnedPlayerRow } from './account-model'

// own is the visitor's linked player, which is always on the page and can't be pinned
export type PinChoiceState = 'open' | 'pinned' | 'own'

// hit is null for a typed id the search doesn't know, which can be pinned all the same
export type PinChoice = { brawlhallaId: number; hit: DiscoveryPlayerHitContract | null; state: PinChoiceState }

export type Taken = { pinnedIds: ReadonlySet<number>; ownId: number | null }

const mostChoices = 6

function stateOf(brawlhallaId: number, { pinnedIds, ownId }: Taken): PinChoiceState {
  if (brawlhallaId === ownId) {
    return 'own'
  }

  return pinnedIds.has(brawlhallaId) ? 'pinned' : 'open'
}

// the first found players, and a typed id among them or on its own
export function pinChoices(players: DiscoveryPlayerHitContract[], query: string, taken: Taken): PinChoice[] {
  const found = players.slice(0, mostChoices).map((hit): PinChoice => {
    return { brawlhallaId: hit.brawlhallaId, hit, state: stateOf(hit.brawlhallaId, taken) }
  })

  const typedId = typedPlayerId(query)

  if (typedId === null || found.some(({ brawlhallaId }) => brawlhallaId === typedId)) {
    return found
  }

  return [...found, { brawlhallaId: typedId, hit: null, state: stateOf(typedId, taken) }]
}

// what enter pins: the highlighted choice, else the player whose id was typed. null when that one is taken
export function enterChoice(choices: PinChoice[], activeIndex: number, query: string): PinChoice | null {
  const typedId = typedPlayerId(query)
  const choice = choices[activeIndex] ?? choices.find(({ brawlhallaId }) => brawlhallaId === typedId)

  return choice?.state === 'open' ? choice : null
}

// the row a pin gets the moment it is pressed, from what its search result said
export function arrivingRow({ brawlhallaId, hit }: PinChoice): PinnedPlayerRow {
  return {
    brawlhallaId,
    name: hit?.name ?? null,
    legendNameKey: hit?.bestLegendNameKey ?? null,
    region: hit?.region ?? null,
    tier: null,
    rating: hit?.rating ?? null,
    peakRating: null,
    wins: 0,
    games: 0,
    topLegends: [],
    seasonRatings: [],
    isArriving: true,
  }
}
