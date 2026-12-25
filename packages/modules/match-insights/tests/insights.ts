import type { MatchInsights } from '@brawltome/contracts'
import { readMatchInsights } from '../index'
import type { RawLine } from './derive'
import { asRawLine } from './derive'
import type { FixtureName } from './fixtures'
import { fixtureNames, readFixtureLine } from './fixtures'

export type Fixture = { name: FixtureName; line: RawLine; insights: MatchInsights }

const cache = new Map<FixtureName, Fixture>()

// read without a level layout, once per test run
export function fixtures(): Fixture[] {
  return fixtureNames.map((name) => {
    const cached = cache.get(name)

    if (cached) {
      return cached
    }

    const line = readFixtureLine(name)
    const insights = readMatchInsights(line, null)

    if (!insights) {
      throw new Error(`read insights for fixture ${name}: the line was not read as a stock match`)
    }

    const fixture = { name, line: asRawLine(line), insights }

    cache.set(name, fixture)

    return fixture
  })
}

// one case per player of every fixture, for describe.each
export function playerCases() {
  return fixtures().flatMap((fixture) =>
    fixture.insights.summary.players.map((player) => ({
      fixture,
      slot: player.slot,
      label: `${fixture.name} slot ${player.slot}`,
    })),
  )
}

export function playerOf(fixture: Fixture, slot: number) {
  const player = fixture.insights.summary.players.find((entry) => entry.slot === slot)

  if (!player) {
    throw new Error(`find summary player ${slot} in ${fixture.name}: missing`)
  }

  return player
}

export function extrasOf(fixture: Fixture, slot: number) {
  const extras = fixture.insights.extras.players.find((entry) => entry.slot === slot)

  if (!extras) {
    throw new Error(`find extras for ${slot} in ${fixture.name}: missing`)
  }

  return extras
}

export function insightOf(fixture: Fixture, slot: number) {
  const insight = fixture.insights.insights.players.find((player) => player.slot === slot)

  if (!insight) {
    throw new Error(`find insight for slot ${slot} in ${fixture.name}: missing`)
  }

  return insight
}
