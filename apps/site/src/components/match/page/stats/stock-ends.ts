import type { Stock } from '@brawltome/contracts'
import type { MatchPlayer } from '../../match-players'
import type { MatchStory, StoryHit, StoryKo, StoryOpening } from '../match-story'
import { killingHitsOf } from '../match-story'
import { livedChancesOf } from './kill-chances'

// one life and what ended it; no KO for the one still standing at the end
export type StockEnd = {
  stock: Stock
  ko: StoryKo | null
  // the string that took it, or the one move when no opening is credited
  hits: StoryHit[]
  // the kill chances it lived through before
  lived: StoryOpening[]
}

export function readStockEnds({ insight, slot }: MatchPlayer, story: MatchStory): StockEnd[] {
  return insight.stocks.map((stock) => {
    const ko = story.kos.find((entry) => entry.victim === slot && entry.timeMs === stock.knockout?.timeMs) ?? null

    return { stock, ko, hits: ko ? killingHitsOf(ko) : [], lived: livedChancesOf(story, stock) }
  })
}
