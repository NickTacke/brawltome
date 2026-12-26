import { legendBoardRatingFloor } from '@brawltome/contracts'
import type { LadderPlayer, LadderStanding } from '@brawltome/player'

// checkedAt is the last read, observedAt the last one that worked, and rating what that one said
export type CheckedPlayer = LadderPlayer & {
  checkedAt: Date
  observedAt: Date | null
  rating: number | null
  // reads from before 2026-12-23 kept no Elo per legend
  hasLegendRatings: boolean
}

const hourMs = 60 * 60 * 1000
const dayMs = 24 * hourMs

const refreshAfterMs = 6 * dayMs
const readAgainAfterMs = dayMs

// a legend's Elo is almost never above the player's own, so with everybody from here a legend's best players are complete down
// to this Elo
export const legendRatingFloor = legendBoardRatingFloor

// of the 1,800 calls we may make to V1 in five minutes. everything together stayed below this in December 2026, so
// above it something else needs them more
const busyV1Calls = 1_300

export function isV1Busy(callsInWindow: number): boolean {
  return callsInWindow > busyV1Calls
}

type SeenPlayer = CheckedPlayer & { observedAt: Date }

function wasSeen(player: CheckedPlayer): player is SeenPlayer {
  return player.observedAt !== null
}

function hasChangedSince(player: SeenPlayer, standing: LadderStanding | undefined): boolean {
  if (standing) {
    return !player.hasLegendRatings || standing.changedAt > player.observedAt
  }

  // they have dropped below the floor, and the last read still has them above it
  return player.rating !== null && player.rating >= legendRatingFloor
}

// everybody nobody has seen yet, in the order they were given in, then those who failed, and then those who have
// played since or whose picks are old, longest ago first. nobody is read twice within a day. somebody who left the
// ladder's top is still read every six days, so next season can be compared with how they ended this one
export function playersDue(standings: LadderStanding[], checkedPlayers: CheckedPlayer[], now: Date): LadderPlayer[] {
  const msSince = (date: Date) => now.getTime() - date.getTime()
  const onLadder = new Map(standings.map((standing) => [standing.brawlhallaId, standing]))
  const checkedIds = new Set(checkedPlayers.map(({ brawlhallaId }) => brawlhallaId))
  const neverChecked = standings.filter(({ brawlhallaId }) => !checkedIds.has(brawlhallaId))
  const readable = checkedPlayers.filter(({ checkedAt }) => msSince(checkedAt) >= readAgainAfterMs)
  const neverSeen = readable.filter(({ observedAt }) => observedAt === null)

  const outdated = readable
    .filter(wasSeen)
    .filter(
      (player) =>
        msSince(player.observedAt) >= refreshAfterMs || hasChangedSince(player, onLadder.get(player.brawlhallaId)),
    )
    .toSorted((left, right) => left.checkedAt.getTime() - right.checkedAt.getTime())

  // the ladder knows when somebody has moved to another region
  const readBefore = [...neverSeen, ...outdated].map((player) => onLadder.get(player.brawlhallaId) ?? player)

  return [...neverChecked, ...readBefore]
}
