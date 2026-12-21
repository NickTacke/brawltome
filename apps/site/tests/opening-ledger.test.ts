import { describe, expect, test } from 'bun:test'
import type { CauseRecord, PunishCause } from '@brawltome/contracts'
import type { StoryOpening } from '../src/components/match/page/match-story'
import { readMatchStory } from '../src/components/match/page/match-story'
import { readOpeningLedger } from '../src/components/match/page/stats/opening-ledger'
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

describe('the opening ledger', () => {
  test('a row holds the openings a player won and lost one way, with what each side was worth', () => {
    const whiff = readOpeningLedger(duel, causes, 1).rows.find((row) => row.cause === 'whiff')

    expect(whiff?.label).toBe('Whiff punish')
    expect(whiff?.won.map((opening) => opening.index)).toEqual([3])
    expect(whiff?.lost.map((opening) => opening.index)).toEqual([1, 2])
    expect(whiff?.damageWon).toBe(10)
    expect(whiff?.damageLost).toBe(44)
    expect(whiff?.netDamage).toBe(-34)
  })

  test('the difference is the one between the two numbers shown', () => {
    const close = openingsOf(
      { attacker: 1, target: 2, cause: 'clean', damage: 78.6, startMs: 1000 },
      { attacker: 2, target: 1, cause: 'clean', damage: 29.4, startMs: 2000 },
    )

    // 79 and 29, though 49.2 lie between them
    expect(readOpeningLedger(close, causes, 1).rows[0]?.netDamage).toBe(50)
  })

  test('the rows go from the way that paid best to the one that cost most, and a way nobody used is left out', () => {
    const ledger = readOpeningLedger(duel, causes, 1)

    expect(ledger.rows.map((row) => row.cause)).toEqual(['clean', 'whiff'])
  })

  test('the other player reads the same openings the other way round', () => {
    const ledger = readOpeningLedger(duel, causes, 2)

    expect(ledger.rows.map((row) => [row.cause, row.netDamage])).toEqual([
      ['whiff', 34],
      ['clean', -36],
    ])

    expect([ledger.won, ledger.lost]).toEqual([2, 3])
  })

  test('the totals count every opening and the longest bar is the biggest side of any row', () => {
    const ledger = readOpeningLedger(duel, causes, 1)

    expect([ledger.won, ledger.lost]).toEqual([3, 2])
    expect(ledger.longestDamage).toBe(44)
  })

  test("in a 2v2 one enemy's openings stay together, and a teammate's are not the player's", () => {
    const doubles = openingsOf(
      { attacker: 4, target: 1, cause: 'dodge', damage: 12, startMs: 1000 },
      { attacker: 3, target: 1, cause: 'dodge', damage: 18, startMs: 2000 },
      { attacker: 4, target: 1, cause: 'dodge', damage: 9, startMs: 3000 },
      { attacker: 2, target: 3, cause: 'dodge', damage: 40, startMs: 4000 },
    )

    const ledger = readOpeningLedger(doubles, causes, 1)

    expect(ledger.rows[0]?.lost.map((opening) => opening.attacker)).toEqual([3, 4, 4])
    expect(ledger.rows[0]?.lost.map((opening) => opening.startMs)).toEqual([2000, 1000, 3000])
    expect(ledger.won).toBe(0)
  })

  test('a match without openings has no rows and no bar to scale', () => {
    const ledger = readOpeningLedger([], causes, 1)

    expect(ledger.rows).toEqual([])
    expect(ledger.longestDamage).toBe(0)
  })

  test.each(['duel-a', 'doubles-a'] as const)('%s: the rows add up to the causes the insights counted', (name) => {
    const read = readInsights(name)
    const { openings } = readMatchStory(read)

    for (const player of read.insights.players) {
      const ledger = readOpeningLedger(openings, player.neutral.causes, player.slot)

      for (const row of ledger.rows) {
        const counted = player.neutral.causes.find((record) => record.cause === row.cause)

        expect([row.won.length, row.lost.length]).toEqual([counted?.won ?? 0, counted?.lost ?? 0])
        expect(row.damageWon).toBeCloseTo(counted?.damageWon ?? 0, 6)
        expect(row.damageLost).toBeCloseTo(counted?.damageLost ?? 0, 6)
      }

      expect([ledger.won, ledger.lost]).toEqual([player.neutral.openingsWon, player.neutral.openingsLost])
    }
  })
})
