import type {
  AccountApiContract,
  PlayerRankedProfileContract,
  PrimaryPlayerVerificationStateContract,
  SeasonStartContract,
  SignedInPcContract,
} from '@brawltome/contracts'
import { fixEncoding } from '../../lib'
import type { ChartPoint } from '../player/rating-seasons'
import { seasonsWithPoints } from '../player/rating-seasons'
import type { Placed } from '../player/side-summary'
import { rankedStanding } from '../player/side-summary'

// every fact but the id is missing when the site has never stored the player
export type PinnedPlayerRow = {
  brawlhallaId: number
  name: string | null
  legendNameKey: string | null
  // worn last on that legend
  lastSkinId: number | null
  region: string | null
  tier: string | null
  rating: number | null
  peakRating: number | null
  games: number
  // the legends with the most ranked games this season
  topLegends: TopLegend[]
  // a line needs two of them
  seasonRatings: SeasonRating[]
  // true for a pin of a moment ago, shown with what the search knew until the page has read the player
  isArriving?: boolean
}

export type TopLegend = { key: string; rating: number; tier: string; games: number }

export type SeasonRating = Pick<ChartPoint, 'time' | 'rating'>

// null until the season has a line
export function seasonChange({ seasonRatings }: Pick<PinnedPlayerRow, 'seasonRatings'>): number | null {
  const first = seasonRatings[0]
  const last = seasonRatings.at(-1)

  return first && last && first !== last ? last.rating - first.rating : null
}

export function playerLabel(player: Pick<PinnedPlayerRow, 'brawlhallaId' | 'name'>): string {
  return player.name ? fixEncoding(player.name) : `Player ${player.brawlhallaId}`
}

export type Verification =
  | { status: 'verified'; player: PinnedPlayerRow; standing: Placed | null }
  | { status: 'pending' }
  | { status: 'stalled' }
  | { status: 'failed' }
  | { status: 'conflict' }
  | { status: 'unverified' }

export type SignedInAccount = {
  displayName: string
  avatarUrl: string | null
}

// failed when only the keys couldn't be read, the rest of the page still shows
export type ApiState = { status: 'loaded'; api: AccountApiContract } | { status: 'failed' }

// the pcs the windows app is signed in on
export type SignedInPcs = { status: 'loaded'; pcs: SignedInPcContract[] } | { status: 'failed' }

export type AccountPage =
  | { kind: 'signedOut'; signInUrl: string }
  | {
      kind: 'signedIn'
      account: SignedInAccount
      verification: Verification
      // every pin but the verified account, in the stored order
      pins: PinnedPlayerRow[]
      // the stored order of every pin, which a reorder has to send back whole
      pinOrder: number[]
      verifySteamUrl: string
      apiState: ApiState
      signedInPcs: SignedInPcs
    }

export type PlayerFacts = {
  name: string | null
  mainLegendKey: string | null
  lastSkinOf: (legendKey: string | null) => number | null
  ranked: PlayerRankedProfileContract | null
}

const topLegendCount = 6

function topLegends(facts: PlayerFacts | undefined): TopLegend[] {
  const played = (facts?.ranked?.snapshot?.rankedLegends ?? []).filter(({ games }) => games > 0)

  return played
    .sort((left, right) => right.games - left.games)
    .slice(0, topLegendCount)
    .map(({ legendNameKey, rating, tier, games }) => ({ key: legendNameKey, rating, tier, games }))
}

function currentSeasonPoints(facts: PlayerFacts | undefined, seasonStarts: SeasonStartContract[]): ChartPoint[] {
  const history = facts?.ranked?.snapshot?.ratingHistory ?? []
  const currentSeason = seasonStarts.at(-1)?.season

  return seasonsWithPoints(history, seasonStarts).find(({ id }) => id === currentSeason)?.points ?? []
}

export function toPinnedPlayerRow(
  brawlhallaId: number,
  facts: PlayerFacts | undefined,
  seasonStarts: SeasonStartContract[],
): PinnedPlayerRow {
  const oneVsOne = facts?.ranked?.snapshot?.oneVsOne
  const mainLegend = facts?.ranked?.snapshot?.mainLegend?.legendNameKey
  const legendNameKey = mainLegend ?? facts?.mainLegendKey ?? null

  return {
    brawlhallaId,
    name: facts?.name ?? null,
    legendNameKey,
    lastSkinId: facts?.lastSkinOf(legendNameKey) ?? null,
    region: oneVsOne?.region ?? null,
    tier: oneVsOne?.tier ?? null,
    rating: oneVsOne?.rating ?? null,
    peakRating: oneVsOne?.peakRating ?? null,
    games: oneVsOne?.games ?? 0,
    topLegends: topLegends(facts),
    seasonRatings: currentSeasonPoints(facts, seasonStarts).map(({ time, rating }) => ({ time, rating })),
  }
}

// a check finishes within a few minutes, so one still pending after this is stuck and the visitor should try again
const stalledAfterMs = 15 * 60 * 1000

// the verified account wins over any later attempt; without one, the latest attempt counts
export function toVerification(
  state: PrimaryPlayerVerificationStateContract,
  factsById: ReadonlyMap<number, PlayerFacts>,
  seasonStarts: SeasonStartContract[],
  now: Date,
): Verification {
  const primaryPlayer = state.primaryPlayer

  if (primaryPlayer) {
    const facts = factsById.get(primaryPlayer.brawlhallaId)
    const row = toPinnedPlayerRow(primaryPlayer.brawlhallaId, facts, seasonStarts)
    const player = { ...row, name: row.name ?? primaryPlayer.name }

    return {
      status: 'verified',
      player,
      standing: rankedStanding(facts?.ranked ?? null),
    }
  }

  const latest = state.attempts[0]

  if (latest?.status === 'pending') {
    const pendingMs = now.getTime() - Date.parse(latest.startedAt)

    return { status: pendingMs > stalledAfterMs ? 'stalled' : 'pending' }
  }

  if (latest?.status === 'failed' || latest?.status === 'conflict') {
    return { status: latest.status }
  }

  return { status: 'unverified' }
}

// a failure is never explained to the page; the server log has the detail
export type PinWriteAnswer = { kind: 'saved'; pinOrder: number[] } | { kind: 'signedOut' } | { kind: 'failed' }

// the secret is in the answer once, no later read can bring it back
export type ApiKeyWriteAnswer =
  | { kind: 'created'; secret: string; api: AccountApiContract }
  | { kind: 'deleted'; api: AccountApiContract }
  | { kind: 'signedOut' }
  | { kind: 'failed' }

export type PcSignOutAnswer = { kind: 'removed' } | { kind: 'signedOut' } | { kind: 'failed' }

export type SignOutAnswer = { kind: 'signedOut' } | { kind: 'failed' }
