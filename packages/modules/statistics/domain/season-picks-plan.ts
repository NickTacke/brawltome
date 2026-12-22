import type { RankedRegion } from '@brawltome/game-data/ranked'
import type { LadderPlayer } from '@brawltome/player'

// checkedAt is the last read, observedAt the last one that worked
export type CheckedPlayer = LadderPlayer & { checkedAt: Date; observedAt: Date | null }

const hourMs = 60 * 60 * 1000
const dayMs = 24 * hourMs

const refreshAfterMs = 6 * dayMs
const retryAfterMs = dayMs

export const platinumRatingFloor = 1680

// platinum players are only collected so that those who reach diamond next season can be compared with this one. a
// region needs 400 for shares of its own, and the big regions get more because they weigh more worldwide. about 4,000
// players together
const platinumPlayersPerRegion = 400
const platinumPlayersByLadder = 2500

export function platinumSampleSizes(playersByRegion: ReadonlyMap<RankedRegion, number>): Map<RankedRegion, number> {
  const everyone = [...playersByRegion.values()].reduce((total, players) => total + players, 0)

  return new Map(
    [...playersByRegion].map(([region, players]) => {
      const shareOfLadder = Math.round((platinumPlayersByLadder * players) / everyone)

      return [region, Math.max(platinumPlayersPerRegion, shareOfLadder)]
    }),
  )
}

// everybody nobody has seen yet, in the order they were given in, and then those whose picks are old. players who were
// seen this season stay on the list when they leave the ladder's top, or they would count as diamond for good
export function playersDue(players: LadderPlayer[], checkedPlayers: CheckedPlayer[], now: Date): LadderPlayer[] {
  const msSince = (date: Date) => now.getTime() - date.getTime()
  const onLadder = new Map(players.map((player) => [player.brawlhallaId, player]))
  const checkedIds = new Set(checkedPlayers.map(({ brawlhallaId }) => brawlhallaId))
  const neverChecked = players.filter(({ brawlhallaId }) => !checkedIds.has(brawlhallaId))
  const retryable = checkedPlayers.filter(({ checkedAt }) => msSince(checkedAt) >= retryAfterMs)
  const neverSeen = retryable.filter(({ observedAt }) => observedAt === null)

  const outdated = retryable
    .filter(({ observedAt }) => observedAt !== null && msSince(observedAt) >= refreshAfterMs)
    .toSorted((left, right) => left.checkedAt.getTime() - right.checkedAt.getTime())

  // the ladder knows when somebody has moved to another region
  const readBefore = [...neverSeen, ...outdated].map((player) => onLadder.get(player.brawlhallaId) ?? player)

  return [...neverChecked, ...readBefore]
}
