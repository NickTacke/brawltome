import { describe, expect, test } from 'bun:test'
import { digestArtInputs } from '../domain/art/art-inputs'
import type { ArtLine, ArtTimeline } from './fixtures/lines'
import { makeArtLine } from './fixtures/lines'

type Edit = (line: ArtLine, timeline: ArtTimeline) => void

function digestOf(edit?: Edit): string | null {
  return digestArtInputs(JSON.parse(makeArtLine(edit)))
}

const unchanged = digestOf()

// each changes one part the export reads
const drawnParts: Record<string, Edit> = {
  'a look': (line) => {
    line.match.players[0] = { ...line.match.players[0], look: { skin: { id: 9 } } }
  },
  'the animation list': (_, timeline) => {
    timeline.animations.push(['Animation_Imugi', 'Taunt'])
  },
  'a weapon held': (_, timeline) => {
    timeline.state['1'] = { ...timeline.state['1'], weapon: [[375, 'Axe']] }
  },
  'a recorded look': (_, timeline) => {
    timeline.playerLooks = [{ customArt: [], colorSwaps: [] }]
  },
  'an object’s file': (_, timeline) => {
    timeline.objects[0] = { ...timeline.objects[0], file: 'SFX_2.swf' }
  },
  'a sidekick’s states': (_, timeline) => {
    timeline.sidekicks[0] = { ...timeline.sidekicks[0], states: [] }
  },
  'the patch': (line) => {
    line.patch = '11.01'
  },
  'the map': (line) => {
    line.match.map = { id: 7, name: 'Kings Pass' }
  },
}

describe('digestArtInputs', () => {
  test('two copies of a line draw the same', () => {
    expect(unchanged).toBeString()
    expect(digestOf()).toBe(unchanged)
  })

  test('sounds, the checks left unchecked and where an object moves draw nothing', () => {
    const changed = digestOf((line, timeline) => {
      timeline.sounds = [[600, 'Hit_Axe']]
      timeline.objects[0] = { ...timeline.objects[0], transform: [[579, 1, 0, 0, 1, 5, 5]] }
      line.reliability.unchecked = ['weapon', 'move', 'sounds']
    })

    expect(changed).toBe(unchanged)
  })

  test.each(Object.entries(drawnParts))('%s draws something else', (_, edit) => {
    expect(digestOf(edit)).not.toBe(unchanged)
  })

  test('a part one line has and the other lacks draws something else', () => {
    const lacking = digestOf((_, timeline) => {
      delete timeline.playerLooks
    })

    expect(lacking).not.toBe(unchanged)
  })

  test('a line without a timeline has no digest', () => {
    const withoutTimeline = digestOf((line) => {
      delete line.timeline
    })

    expect(withoutTimeline).toBeNull()
  })
})
