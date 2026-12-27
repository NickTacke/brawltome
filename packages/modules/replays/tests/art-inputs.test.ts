import { describe, expect, test } from 'bun:test'
import type { ArtInputPart } from '../domain/art/art-inputs'
import { ART_INPUT_FIELDS, digestArtInputs } from '../domain/art/art-inputs'
import type { ArtLine, ArtTimeline } from './fixtures/lines'
import { makeArtLine } from './fixtures/lines'

type Edit = (line: ArtLine, timeline: ArtTimeline) => void

function digestOf(edit?: Edit): string | null {
  return digestArtInputs(JSON.parse(makeArtLine(edit)))
}

const unchanged = digestOf()

// where each part sits in the line, the first player's, object and sidekick standing for all of them
const partOf: Record<ArtInputPart, (line: ArtLine, timeline: ArtTimeline) => Record<string, unknown>> = {
  line: (line) => line,
  match: (line) => line.match,
  player: (line) => line.match.players[0],
  timeline: (_, timeline) => timeline,
  state: (_, timeline) => timeline.state['1'],
  object: (_, timeline) => timeline.objects[0],
  sidekick: (_, timeline) => timeline.sidekicks[0],
}

// each field the digest names, with another value for it. written out again here, so a field added to the list or
// taken out of it fails the first test
const drawnFields: Record<string, unknown> = {
  'line.patch': '11.01',
  'match.map': { id: 7, name: 'Kings Pass' },
  'player.slot': 3,
  'player.name': 'Charlie',
  'player.legend': { id: 3, name: 'Bodvar' },
  'player.look': { skin: { id: 9, name: 'Other' } },
  'timeline.playerLooks': [{ customArt: [], colorSwaps: [] }],
  'timeline.startStep': 400,
  'timeline.endStep': 4000,
  'timeline.animations': [['Animation_Imugi', 'Taunt']],
  'timeline.objectAnimations': [['a__Effects', 'Block']],
  'timeline.objectLooks': [{ customArt: [], colorSwaps: [] }],
  'state.animation': [[375, 1, 0, 1]],
  'state.weapon': [[375, 'Axe']],
  'state.look': [[375, 1]],
  'object.from': 580,
  'object.to': 610,
  'object.class': 'a__Other',
  'object.file': 'SFX_2.swf',
  'object.look': 1,
  'object.animation': [[579, 1, 0, 1]],
  'sidekick.file': 'Gfx_Other.swf',
  'sidekick.look': 1,
  'sidekick.animation': [[375, 1, 0, 1]],
  'sidekick.states': [],
}

// each changes a field the export doesn't read
const undrawnFields: Record<string, Edit> = {
  sounds: (_, timeline) => {
    timeline.sounds = [[600, 'Hit_Axe']]
  },
  seconds: (line) => {
    line.seconds = 99
  },
  'reliability.unchecked': (line) => {
    line.reliability.unchecked = ['weapon', 'move', 'sounds']
  },
  'state.damage': (_, timeline) => {
    timeline.state['1'] = { ...timeline.state['1'], damage: [[600, 9.7]] }
  },
  'object.transform': (_, timeline) => {
    timeline.objects[0] = { ...timeline.objects[0], transform: [[579, 1, 0, 0, 1, 5, 5]] }
  },
}

describe('digestArtInputs', () => {
  test('the fields changed below are the ones the digest names', () => {
    const named = Object.entries(ART_INPUT_FIELDS).flatMap(([part, names]) => names.map((name) => `${part}.${name}`))

    expect(Object.keys(drawnFields).toSorted()).toEqual(named.toSorted())
  })

  test('two copies of a line draw the same', () => {
    expect(unchanged).toBeString()
    expect(digestOf()).toBe(unchanged)
  })

  test.each(Object.entries(drawnFields))('another %s draws something else', (path, value) => {
    const [part, name] = path.split('.') as [ArtInputPart, string]

    const changed = digestOf((line, timeline) => {
      partOf[part](line, timeline)[name] = value
    })

    expect(changed).not.toBe(unchanged)
  })

  test.each(Object.entries(undrawnFields))('another %s draws the same', (_, edit) => {
    expect(digestOf(edit)).toBe(unchanged)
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
