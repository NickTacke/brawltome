import { describe, expect, test } from 'bun:test'
import type { CauseRecord, PunishCause } from '@brawltome/contracts'
import type { StoryOpening } from '../src/components/match/page/match-story'
import { readMatchStory } from '../src/components/match/page/match-story'
import { damageBySlot, readNeutralCauses } from '../src/components/match/page/stats/neutral-causes'
import { readInsights } from './match-fixtures'

const labels: Record<string, string> = { whiff: 'Whiff punish', dodge: 'Dodge punish', clean: 'Clean hit' }

function cause(name: PunishCause): CauseRecord {
  return { cause: name, label: labels[name] ?? name, won: 0, lost: 0, damageWon: 0, damageLost: 0 }
}

const causes = [cause('whiff'), cause('dodge'), cause('clean')]

type OpeningInput = { attacker: number; target: number; cause: PunishCause; damage: number; startMs: number }

function openingsOf(...inputs: OpeningInput[]): StoryOpening[] {
  return inputs.map((input, index) => ({
    ...input,
    index,
    endMs: input.startMs,
    startStep: input.startMs / 10,
    damageFrom: 0,
    hits: [{ code: 'sair', weapon: 'Sword', damage: input.damage, offsetMs: 0, isTrue: false }],
  }))
}

const duel = openingsOf(
  { attacker: 1, target: 2, cause: 'clean', damage: 20, startMs: 1000 },
  { attacker: 2, target: 1, cause: 'whiff', damage: 30, startMs: 2000 },
  { attacker: 2, target: 1, cause: 'whiff', damage: 14, startMs: 3000 },
  { attacker: 1, target: 2, cause: 'whiff', damage: 10, startMs: 4000 },
  { attacker: 1, target: 2, cause: 'clean', damage: 16, startMs: 5000 },
)

describe('how neutral was won', () => {
  test('a cause holds the openings a player won and lost that way, with what each side did', () => {
    const whiff = readNeutralCauses(duel, causes, 1).find((row) => row.cause === 'whiff')

    expect(whiff?.label).toBe('Whiff punish')
    expect(whiff?.won.map((opening) => opening.index)).toEqual([3])
    expect(whiff?.lost.map((opening) => opening.index)).toEqual([1, 2])
    expect([whiff?.damageWon, whiff?.damageLost]).toEqual([10, 44])
  })

  test('the cause with the most damage on both sides comes first, and one that never happened is left out', () => {
    expect(readNeutralCauses(duel, causes, 1).map((row) => row.cause)).toEqual(['whiff', 'clean'])
    expect(readNeutralCauses([], causes, 1)).toEqual([])
  })

  test('the other player reads the same openings the other way round', () => {
    const sides = readNeutralCauses(duel, causes, 2).map((row) => [row.cause, row.damageWon, row.damageLost])

    expect(sides).toEqual([
      ['whiff', 44, 10],
      ['clean', 0, 36],
    ])
  })

  test("in a 2v2 each enemy has their part of a side, and a teammate's openings are not the player's", () => {
    const doubles = openingsOf(
      { attacker: 4, target: 1, cause: 'dodge', damage: 12, startMs: 1000 },
      { attacker: 3, target: 1, cause: 'dodge', damage: 18, startMs: 2000 },
      { attacker: 4, target: 1, cause: 'dodge', damage: 9, startMs: 3000 },
      { attacker: 2, target: 3, cause: 'dodge', damage: 40, startMs: 4000 },
    )

    const [dodge] = readNeutralCauses(doubles, causes, 1)

    expect(dodge?.won).toEqual([])

    expect(damageBySlot(dodge?.lost ?? [])).toEqual([
      { slot: 3, damage: 18 },
      { slot: 4, damage: 21 },
    ])
  })

  test.each(['duel-a', 'doubles-a'] as const)('%s: adds up to the causes the insights counted', (name) => {
    const read = readInsights(name)
    const { openings } = readMatchStory(read)

    for (const player of read.insights.players) {
      const rows = readNeutralCauses(openings, player.neutral.causes, player.slot)

      for (const row of rows) {
        const counted = player.neutral.causes.find((record) => record.cause === row.cause)

        expect([row.won.length, row.lost.length]).toEqual([counted?.won ?? 0, counted?.lost ?? 0])
        expect(row.damageWon).toBeCloseTo(counted?.damageWon ?? 0, 6)
        expect(row.damageLost).toBeCloseTo(counted?.damageLost ?? 0, 6)
      }

      expect(rows.reduce((total, row) => total + row.won.length, 0)).toBe(player.neutral.openingsWon)
      expect(rows.reduce((total, row) => total + row.lost.length, 0)).toBe(player.neutral.openingsLost)
    }
  })
})
