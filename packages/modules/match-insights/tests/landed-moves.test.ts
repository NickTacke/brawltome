import { describe, expect, test } from 'bun:test'
import { readMatchInsights } from '../index'
import type { RawEvent } from './derive'
import type { FixtureName } from './fixtures'
import { fixtureNames, readFixtureLine } from './fixtures'

type EditableLine = { timeline: { events: RawEvent[] } }

function eventsChanged(name: FixtureName, change: (event: RawEvent) => RawEvent[]): EditableLine {
  const line = readFixtureLine(name) as EditableLine

  line.timeline.events = line.timeline.events.flatMap(change)

  return line
}

// the chakrams' own attacks are named so in the game: `ChakramModeSwapAirDown` is a down air
function asModeSwap(event: RawEvent): RawEvent[] {
  const isAttack = event.type === 'attack' || event.type === 'hit'
  const isSwing = !/Thrown|Explode|^Clash|Bridge|Ender/.test(String(event.move))

  if (!isAttack || !isSwing) {
    return [event]
  }

  return [{ ...event, move: String(event.move).replace(/^[A-Z][a-z]+/, '$&ModeSwap') }]
}

describe('an attack that also joins or splits the chakrams', () => {
  test.each(fixtureNames)('is still that attack in %s', (name) => {
    const plain = readMatchInsights(readFixtureLine(name), null)
    const swapped = readMatchInsights(eventsChanged(name, asModeSwap), null)

    expect(swapped?.summary.players).toEqual(plain?.summary.players)
    expect(swapped?.insights.punishes).toEqual(plain?.insights.punishes)
  })
})

// how often each player threw an item, and how many of those landed
function throwsOf(line: EditableLine, item: string): Array<[number, number]> {
  const players = readMatchInsights(line, null)?.summary.players ?? []

  return players.flatMap(({ moves }) =>
    moves
      .filter(({ key }) => key === `${item}.Throw`)
      .map(({ uses, usesLanded }): [number, number] => [uses, usesLanded]),
  )
}

describe('a sticky bomb, which hits when it sticks and again when it goes off', () => {
  test('landed once for the throw it was', () => {
    const spikes = readFixtureLine('doubles-a') as EditableLine
    const bombs = JSON.parse(JSON.stringify(spikes).replaceAll('SpikeBall', 'StickyBomb')) as EditableLine

    bombs.timeline.events = bombs.timeline.events.flatMap((event) =>
      event.type === 'hit' && event.weapon === 'StickyBomb'
        ? [event, { ...event, step: event.step + 1 }, { ...event, step: event.step + 2 }]
        : [event],
    )

    const landed = throwsOf(spikes, 'SpikeBall')

    expect(landed.some(([uses, usesLanded]) => usesLanded > 0 && usesLanded < uses)).toBe(true)
    expect(throwsOf(bombs, 'StickyBomb')).toEqual(landed)
  })
})
