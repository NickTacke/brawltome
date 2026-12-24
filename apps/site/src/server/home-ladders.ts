import type { LadderModeContract, PlayerContract, PlayerRankedProfileContract } from '@brawltome/contracts'
import { bestTeam, teammateOf } from '../components/player/side-summary'
import type { RegionLadder } from '../components/stats/ladder'
import type { Ladders } from '../components/stats/stats-regions'
import type { LaddersLoader } from './ladders'
import { createLaddersLoader } from './ladders'
import { optionalRead } from './optional-read'

// everyone on a ladder of one region, in the steps of the stats page
export type HomeLadder = Pick<RegionLadder, 'mode' | 'region' | 'players'>

// the ladders a player is on. null for one they aren't on this season, or that couldn't be read
export type HomeLadders = Record<LadderModeContract, HomeLadder | null>

export type LaddersByMode = Record<LadderModeContract, Ladders | null>

function createModeLoader(mode: LadderModeContract): LaddersLoader {
  return createLaddersLoader({ modes: [mode], ...optionalRead })
}

// each mode on its own, so one that can't be read leaves the other two
export function createLaddersByModeLoader(): () => Promise<LaddersByMode> {
  const loadOneVsOne = createModeLoader('1v1')
  const loadTwoVsTwo = createModeLoader('2v2')
  const loadSolo = createModeLoader('solo2v2')

  return async () => {
    const [oneVsOne, twoVsTwo, solo2v2] = await Promise.all([loadOneVsOne(), loadTwoVsTwo(), loadSolo()])

    return { '1v1': oneVsOne, '2v2': twoVsTwo, solo2v2 }
  }
}

type SeenOn = { season: number; region: string }

// a new season's ladder fills from the top down, so on its first day nearly everyone would seem to be near the bottom
const ladderFillsWithinMs = 24 * 60 * 60 * 1000

function isStillFilling({ startsAt }: Ladders): boolean {
  return Date.now() - Date.parse(startsAt) < ladderFillsWithinMs
}

// a standing from an earlier season says nothing about this season's ladder
function homeLadderOf(current: Ladders | null, seen: SeenOn | null): HomeLadder | null {
  if (!current || seen?.season !== current.season || isStillFilling(current)) {
    return null
  }

  const ladder = current.ladders.find(({ region }) => region === seen.region)

  return ladder ? { mode: ladder.mode, region: ladder.region, players: ladder.players } : null
}

// the page takes its best team from the profile, which can still hold teams of an earlier season
function shownTeam({ brawlhallaId, ranked }: PlayerContract, profile: PlayerRankedProfileContract | null) {
  const best = bestTeam(profile?.snapshot?.fixedTeams ?? [])
  const partnerId = best && teammateOf(best, brawlhallaId).id

  return ranked.twoVsTwo.find(({ partner }) => partner.brawlhallaId === partnerId) ?? null
}

export function homeLaddersOf(
  known: PlayerContract,
  profile: PlayerRankedProfileContract | null,
  current: LaddersByMode,
): HomeLadders {
  return {
    '1v1': homeLadderOf(current['1v1'], known.ranked.oneVsOne),
    '2v2': homeLadderOf(current['2v2'], shownTeam(known, profile)),
    solo2v2: homeLadderOf(current.solo2v2, known.ranked.soloTwoVsTwo),
  }
}
