import type { MatchSummaryContract, PlayerHistoryContract } from '@brawltome/contracts'
import type { Line } from '../../matches/list/line-of'
import { lineOf } from '../../matches/list/line-of'
import { playedAtOf } from '../../matches/list/played-at'
import type { ChartMode, LadderPartner } from './chart-lines'
import type { ChartPart } from './chart-parts'

export type PlayerMatch = {
  line: Line
  // the other player of a side of two
  partner: LadderPartner | null
  // by its upload, or about when, by its arrival from another site; null when neither tells
  playedAt: number | null
}

export function teamPartners(ladderSeasons: PlayerHistoryContract[]): LadderPartner[] {
  return ladderSeasons.flatMap(({ ladders }) => ladders.flatMap(({ partner }) => partner ?? []))
}

// a replay has the name of its day and the ladder the newest, so a partner on both goes by the ladder's
function partnerIn({ lead, followed }: Line, onLadder: LadderPartner[]): LadderPartner | null {
  const partner = lead.length === 2 ? lead.find((player) => player !== followed) : undefined

  if (!partner?.brawlhallaId) {
    return null
  }

  const { brawlhallaId, name } = partner

  return onLadder.find((each) => each.brawlhallaId === brawlhallaId) ?? { brawlhallaId, name }
}

export function playerMatches(
  matches: MatchSummaryContract[],
  playerId: number,
  onLadder: LadderPartner[],
): PlayerMatch[] {
  return matches.map((match) => {
    const line = lineOf(match, playerId)
    const playedAt = playedAtOf(match)

    return { line, partner: partnerIn(line, onLadder), playedAt: playedAt === null ? null : Date.parse(playedAt) }
  })
}

function hasSidesOf(size: number, { line }: PlayerMatch): boolean {
  return line.view.kind === 'versus' && line.lead.length === size
}

function isRankedBetween(sideSize: number, match: PlayerMatch): boolean {
  return match.line.match.isRanked && hasSidesOf(sideSize, match)
}

// unranked has no graph of its own, so its matches stand with the ranked ones of as many players
function isInMode(match: PlayerMatch, mode: ChartMode): boolean {
  const { isRanked, queue } = match.line.match

  return (isRanked || queue === 'unranked') && hasSidesOf(mode === '1v1' ? 1 : 2, match)
}

// later pages don't change this, or a list would get shorter while it loads more
export function hasPlayedMode(matches: PlayerMatch[], mode: ChartMode, newestCount: number): boolean {
  return matches.slice(0, newestCount).some((match) => isInMode(match, mode))
}

// everything they played when none of the newest was in this mode
export function matchesOfMode(matches: PlayerMatch[], mode: ChartMode, newestCount: number): PlayerMatch[] {
  return hasPlayedMode(matches, mode, newestCount) ? matches.filter((match) => isInMode(match, mode)) : matches
}

// a replay doesn't tell a pair that queued together from one the solo queue put together, so solo queue has none
function isOnLadder(match: PlayerMatch, mode: ChartMode, team: LadderPartner | null): boolean {
  if (mode === '1v1') {
    return isRankedBetween(1, match)
  }

  return mode === '2v2' && isRankedBetween(2, match) && match.partner?.brawlhallaId === team?.brawlhallaId
}

export function matchesInPart(
  matches: PlayerMatch[],
  { after, end }: ChartPart,
  mode: ChartMode,
  team: LadderPartner | null,
): PlayerMatch[] {
  return matches.filter(
    (match) =>
      match.playedAt !== null && match.playedAt > after && match.playedAt <= end && isOnLadder(match, mode, team),
  )
}
