import type { MatchPlayer } from '../../match-players'
import type { Clip } from '../clips/clip'
import { clipOfHit, clipOfOpening } from '../clips/clip'
import type { MatchStory, StoryOpening } from '../match-story'
import type { TeamHit } from '../replay/team-hits'
import { killDamage } from './kill-chances'
import { readStockEnds } from './stock-ends'

// early: before kill range. lived: they were past it and survived. took: the stock. team: a teammate's hit
export type RangeLook = 'early' | 'lived' | 'took' | 'team'

// what did the damage: an opening, or a teammate's move
type Source = { attacker: number; look: RangeLook; clip: Clip }

// a stretch of a stock's damage and what did it
export type RangeBlock = Source & { timeMs: number; from: number; to: number }

export type RangeRow = {
  key: string
  slot: number
  isUp: boolean
  killer: number | null
  // the damage it went at, or is at when it is still up
  endDamage: number
  blocks: RangeBlock[]
}

type Dealt = { timeMs: number; damage: number; source: Source }

function lookOf(opening: StoryOpening): RangeLook {
  if (opening.isKo) {
    return 'took'
  }

  return opening.damageFrom >= killDamage ? 'lived' : 'early'
}

function dealtByOpening(story: MatchStory, opening: StoryOpening): Dealt[] {
  const source = { attacker: opening.attacker, look: lookOf(opening), clip: clipOfOpening(story, opening) }

  return opening.hits.map(({ offsetMs, damage }) => ({ timeMs: opening.startMs + offsetMs, damage, source }))
}

function dealtByTeammate(hit: TeamHit): Dealt {
  const source: Source = { attacker: hit.attacker, look: 'team', clip: clipOfHit(hit) }

  return { timeMs: hit.timeMs, damage: hit.damage, source }
}

function dealtTo(slot: number, story: MatchStory, teamHits: TeamHit[]): Dealt[] {
  const byEnemies = story.openings.filter(({ target }) => target === slot).flatMap((own) => dealtByOpening(story, own))
  const byTeammates = teamHits.filter(({ target }) => target === slot).map(dealtByTeammate)

  return [...byEnemies, ...byTeammates].toSorted((left, right) => left.timeMs - right.timeMs)
}

// two enemies can be hitting at once, so the damage is stacked hit by hit, and hits of one opening in a row are one
// block
function stack(dealt: Dealt[]): RangeBlock[] {
  const blocks: RangeBlock[] = []

  for (const [index, { timeMs, damage, source }] of dealt.entries()) {
    const last = blocks.at(-1)
    const from = last?.to ?? 0

    if (last && dealt[index - 1]?.source === source) {
      last.to += damage
    } else {
      blocks.push({ ...source, timeMs, from, to: from + damage })
    }
  }

  return blocks
}

function rowsOf(player: MatchPlayer, story: MatchStory, teamHits: TeamHit[]): RangeRow[] {
  const { slot } = player
  const dealt = dealtTo(slot, story, teamHits)

  return readStockEnds(player, story).map(({ stock, ko }) => ({
    key: `${slot}-${stock.index}`,
    slot,
    isUp: ko === null,
    killer: ko?.killer ?? null,
    endDamage: ko?.damage ?? stock.damageTaken,
    blocks: stack(dealt.filter(({ timeMs }) => timeMs >= stock.startMs && timeMs < stock.endMs)),
  }))
}

export function readRangeRows(players: MatchPlayer[], story: MatchStory, teamHits: TeamHit[]): RangeRow[] {
  return players.flatMap((player) => rowsOf(player, story, teamHits))
}

// a little past the most damage anyone lived to
export function rangeEndOf(rows: RangeRow[]): number {
  return Math.max(killDamage + 50, ...rows.map((row) => row.endDamage + 15))
}
