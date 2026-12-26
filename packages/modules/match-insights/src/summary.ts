import type { InsightSummary, SummaryKo, SummaryPlayer } from '@brawltome/contracts'
import type { MatchFacts } from './facts'
import { legendNamesOf } from './legend-names'
import type { LinePlayer } from './line'
import { readMoveRows, readWeaponRows } from './moves'
import type { MatchRecord } from './record'
import { sideOf, startingStocksOf, statsOf, toMs } from './record'
import { winningSides } from './sides'

function readKos(record: MatchRecord): SummaryKo[] {
  return record.events.flatMap((event): SummaryKo[] =>
    event.type === 'ko'
      ? [{ timeMs: toMs(record, event.step), victim: event.player, killer: event.killer, damage: event.damage }]
      : [],
  )
}

function dodgeDirections(record: MatchRecord, slot: number): Record<string, number> {
  const directions: Record<string, number> = {}

  for (const event of record.events) {
    if (event.type !== 'dodge' || event.player !== slot) {
      continue
    }

    const direction = event.direction || 'spot'

    directions[direction] = (directions[direction] ?? 0) + 1
  }

  return directions
}

function perMinute(record: MatchRecord, value: number): number {
  const minutes = record.durationMs / 60_000

  return minutes > 0 ? value / minutes : 0
}

function readPlayer(facts: MatchFacts, winners: Set<number>, player: LinePlayer): SummaryPlayer {
  const { record } = facts
  const stats = statsOf(record, player.slot)
  const strikes = facts.strikes.filter((strike) => strike.attacker === player.slot)
  const throws = record.events.filter((event) => event.type === 'throw').filter((event) => event.player === player.slot)
  const moves = readMoveRows(stats, strikes, throws)
  const directions = dodgeDirections(record, player.slot)
  const dodges = Object.values(directions).reduce((total, count) => total + count, 0)
  const timeTotal = stats.TimeInAir + stats.TimeOnGround + stats.TimeOnWall
  const shareOf = (time: number) => (timeTotal > 0 ? time / timeTotal : 0)
  const side = sideOf(record, player.slot)

  return {
    slot: player.slot,
    brawlhallaId: player.brawlhallaId || null,
    name: player.name,
    ...legendNamesOf(player.legend),
    side,
    isWinner: winners.has(side),
    stocksLeft: Math.max(0, startingStocksOf(record, player.slot) - stats.Deaths),
    score: stats.Score ?? null,
    kos: stats.KOs,
    falls: stats.Deaths,
    damageDealt: stats.DamageDealt,
    damageTaken: stats.DamageTaken,
    dodges,
    dodgeDirections: directions,
    airShare: shareOf(stats.TimeInAir),
    groundShare: shareOf(stats.TimeOnGround),
    wallShare: shareOf(stats.TimeOnWall),
    damagePerMinute: perMinute(record, stats.DamageDealt),
    dodgesPerMinute: perMinute(record, dodges),
    damageTakenPerFall: stats.Deaths > 0 ? stats.DamageTaken / stats.Deaths : null,
    weapons: readWeaponRows(stats),
    moves,
  }
}

export function readSummary(facts: MatchFacts): InsightSummary {
  const { record } = facts
  const { match } = record.line
  const winners = winningSides(record)

  return {
    mapId: match.map.id,
    mapName: match.map.name,
    modeName: match.rules.mode.name,
    patch: record.line.patch,
    durationMs: record.durationMs,
    players: match.players.map((player) => readPlayer(facts, winners, player)),
    kos: readKos(record),
  }
}
