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

// they often play for hours on end, and one read an hour is enough to follow that
const playedRestMs = hourMs
const restMs = dayMs

// a legend's Elo is almost never above the player's own, so with everybody from here a legend's best players are complete down
// to this Elo
export const legendRatingFloor = legendBoardRatingFloor

// of the 1,800 calls we may make to V1 in five minutes, our last run included. a full run of 120 still fits above it and
// leaves some for the others. nineteen in twenty times everything together stayed below 1,100 in December 2026
const busyV1Calls = 1_500

export function isV1Busy(callsInWindow: number): boolean {
  return callsInWindow > busyV1Calls
}

type SeenPlayer = CheckedPlayer & { observedAt: Date }

function wasSeen(player: CheckedPlayer): player is SeenPlayer {
  return player.observedAt !== null
}

function hasPlayedSince(player: SeenPlayer, standing: LadderStanding | undefined): boolean {
  return standing !== undefined && standing.changedAt > player.observedAt
}

function hasRested(player: CheckedPlayer, standing: LadderStanding | undefined, now: Date): boolean {
  // a failed read moves checkedAt and leaves observedAt behind
  const lastReadWorked = wasSeen(player) && player.observedAt >= player.checkedAt
  const hasNewGames = lastReadWorked && hasPlayedSince(player, standing)

  return now.getTime() - player.checkedAt.getTime() >= (hasNewGames ? playedRestMs : restMs)
}

function hasChangedSince(player: SeenPlayer, standing: LadderStanding | undefined): boolean {
  if (standing) {
    return !player.hasLegendRatings || hasPlayedSince(player, standing)
  }

  // they have dropped below the floor, and the last read still has them above it
  return player.rating !== null && player.rating >= legendRatingFloor
}

// everybody nobody has seen yet, in the order they were given in, then those who failed, and then those who have
// played since or whose picks are old, longest ago first. somebody who has played is read again after an hour, and
// everybody else after a day at the soonest. somebody who left the ladder's top is still read every six days, so next
// season can be compared with how they ended this one
export function playersDue(standings: LadderStanding[], checkedPlayers: CheckedPlayer[], now: Date): LadderPlayer[] {
  const msSince = (date: Date) => now.getTime() - date.getTime()
  const onLadder = new Map(standings.map((standing) => [standing.brawlhallaId, standing]))
  const checkedIds = new Set(checkedPlayers.map(({ brawlhallaId }) => brawlhallaId))
  const neverChecked = standings.filter(({ brawlhallaId }) => !checkedIds.has(brawlhallaId))
  const readable = checkedPlayers.filter((player) => hasRested(player, onLadder.get(player.brawlhallaId), now))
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
