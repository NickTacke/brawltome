import type { Stock } from '@brawltome/contracts'
import type { MatchPlayer } from '../../match-players'
import { stepOfTime } from '../../viewer/use-viewer-review'
import type { MatchStory, StoryHit, StoryKo } from '../match-story'
import { killingHitsOf } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'

// one life and what ended it; no KO for the one still standing at the end
export type StockEnd = {
  stock: Stock
  ko: StoryKo | null
  // the string that took it, or the one move when no opening is credited
  hits: StoryHit[]
  lastedMs: number
}

export function readStockEnds({ insight, slot }: MatchPlayer, story: MatchStory): StockEnd[] {
  return insight.stocks.map((stock) => {
    const ko = story.kos.find((entry) => entry.victim === slot && entry.timeMs === stock.knockout?.timeMs) ?? null

    return { stock, ko, hits: ko ? killingHitsOf(ko) : [], lastedMs: stock.endMs - stock.startMs }
  })
}

const sameLaunchSteps = 3

// how the player held the stick on the hit that sent them out, where the replay recorded it
export function killDiOf(ko: StoryKo, { source }: MatchReplay): string | null {
  const hitStep = stepOfTime(source, ko.flightFromMs)

  const near = (source.launches ?? []).filter(
    (launch) => launch.victim === ko.victim && Math.abs(launch.step - hitStep) <= sameLaunchSteps,
  )

  return near.find((launch) => launch.di !== '')?.di ?? null
}
