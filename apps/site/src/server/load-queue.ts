import type {
  LeaderboardRecentActivityEntry,
  LeaderboardRecentActivityOutput,
  LeaderboardRecentMoversOutput,
} from '@brawltome/contracts'
import { leaderboardRecentActivityOutputSchema, leaderboardRecentMoversOutputSchema } from '@brawltome/contracts'
import type { QueueQuery } from '../components/queue/queue-search'
import { readApi } from './api'
import type { LastSkins } from './last-skins'
import { dress, playerIdsOf, readLastSkins } from './last-skins'
import { optionalRead, readOptional } from './optional-read'

type Rows = LeaderboardRecentActivityEntry[]

type MoversAnswer = Extract<LeaderboardRecentMoversOutput, { status: 'available' }>

export type QueueMovers = { climbers: Rows; drops: Rows; mostGames: Rows }

export type QueuePage = { view: LeaderboardRecentActivityOutput; movers: QueueMovers | null }

function readActivity({ mode, region, page }: QueueQuery): Promise<LeaderboardRecentActivityOutput> {
  const path = `/leaderboards/${mode}/${region}/recent-activity?page=${page}`
  const description = `load the queue for ${mode} ${region} page ${page}`

  return readApi(path, leaderboardRecentActivityOutputSchema, description)
}

async function readMovers({ mode, region }: QueueQuery): Promise<MoversAnswer | null> {
  const path = `/leaderboards/${mode}/${region}/recent-movers`
  const description = `load the queue movers for ${mode} ${region}`
  const movers = await readApi(path, leaderboardRecentMoversOutputSchema, description, optionalRead)

  return movers.status === 'available' ? movers : null
}

function dressMovers({ climbers, drops, mostGames }: QueueMovers, lastSkinOf: LastSkins): QueueMovers {
  const dressAll = (rows: Rows) => rows.map((row) => dress(row, lastSkinOf))

  return { climbers: dressAll(climbers), drops: dressAll(drops), mostGames: dressAll(mostGames) }
}

function dressView<View extends { entries: Rows }>(view: View, lastSkinOf: LastSkins): View {
  return { ...view, entries: view.entries.map((entry) => dress(entry, lastSkinOf)) }
}

// the movers only decorate the page, so a failed read leaves them out
export async function loadQueue(query: QueueQuery): Promise<QueuePage> {
  const [view, movers] = await Promise.all([readActivity(query), readOptional(() => readMovers(query), null)])

  if (view.status === 'unavailable') {
    return { view, movers: null }
  }

  // the two reads each take the latest scan, and one can publish in between
  const shownMovers = movers?.currentSnapshotId === view.currentSnapshotId ? movers : null
  const { climbers, drops, mostGames } = shownMovers ?? { climbers: [], drops: [], mostGames: [] }
  const lastSkinOf = await readLastSkins(playerIdsOf([...view.entries, ...climbers, ...drops, ...mostGames]))

  return { view: dressView(view, lastSkinOf), movers: shownMovers && dressMovers(shownMovers, lastSkinOf) }
}
