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

describe('a thrown item that hits more than once', () => {
  test('landed once for every throw at most', () => {
    const isItemHit = (event: RawEvent) => event.type === 'hit' && /Thrown/.test(String(event.move))

    const again = eventsChanged('doubles-a', (event) =>
      isItemHit(event) ? [event, { ...event, step: event.step + 1 }, { ...event, step: event.step + 2 }] : [event],
    )

    const throws = readMatchInsights(again, null)?.summary.players.flatMap(({ moves }) =>
      moves.filter(({ key }) => key.endsWith('.Throw')),
    )

    expect(throws?.some(({ usesLanded }) => usesLanded > 0)).toBe(true)
    expect(throws?.filter(({ uses, usesLanded }) => usesLanded > uses)).toEqual([])
  })
})
