import { describe, expect, test } from 'bun:test'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkCombo } from '../scripts/combos/check'
import type { ComboFile } from '../scripts/combos/combo-file'
import { listOf } from '../scripts/combos/combo-file'
import { copyGame } from '../scripts/combos/copy-game'
import { OPENER_AT, pressesOf } from '../scripts/combos/pressing'
import { recordCombo } from '../scripts/combos/record'
import type { Wanted } from '../scripts/combos/wanted'
import { tightestOf, windowsOf } from '../scripts/combos/windows'
import type { Input } from '../src'
import { openGame, play } from '../src'
import { readAbout } from '../src/about-game'
import { fakeFight, HIT_AFTER_STEPS } from './support/fake-fight'
import { ABOUT, tinyFiles } from './support/tiny-game'

describe('how a combo is pressed', () => {
  // what the first player holds at each step, as the character the tiny game writes for it
  async function heldAt(inputs: Input[], at: number[], steps: number): Promise<string[]> {
    const game = await openGame(tinyFiles())
    const moments = [...play(game, { presses: pressesOf(inputs, at), steps })]

    return moments.map(({ events }) => /one (.)/.exec(events[0].type)?.[1] ?? '')
  }

  const nothing = '0'
  const right = '8'
  const rightAndJump = 'H'

  test("the opener's direction goes with its button", async () => {
    expect(await heldAt(['jump', 'gravity cancel'], [0, 9], 4)).toEqual([
      rightAndJump,
      rightAndJump,
      rightAndJump,
      nothing,
    ])
  })

  test('the direction of the last press stays until the end', async () => {
    // the opener came before the play begins
    expect(await heldAt(['jump', 'jump'], [-9, 0], 5)).toEqual([rightAndJump, rightAndJump, rightAndJump, right, right])
  })

  test('a direction stays until the next press, and its button for three steps', () => {
    const steersUntil = (dodgeAt: number) => pressesOf(['dlight', 'jump', 'gravity cancel'], [0, 9, dodgeAt])[3]

    expect(pressesOf(['dlight', 'jump', 'gravity cancel'], [0, 9, 14])[2]).toEqual({
      buttons: ['jump'],
      at: 9,
      until: 12,
    })

    expect(steersUntil(14)).toEqual({ buttons: ['right'], at: 9, until: 14 })
    expect(steersUntil(10)).toEqual({ buttons: ['right'], at: 9, until: 10 })
    // pressed together it counts for that step
    expect(steersUntil(9)).toEqual({ buttons: ['right'], at: 9, until: 10 })
  })
})

test('a copy of the game that was cut off is made whole', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'copy-game-'))
  const [from, to] = [join(folder, 'from'), join(folder, 'to')]

  for (const path of ['combos', 'art/sheets']) {
    await mkdir(join(from, path), { recursive: true })
    await mkdir(join(to, path), { recursive: true })
  }

  for (const name of ['game.json', 'game.wasm.br', 'save.bin.br', 'art/sheets/one.webp', 'combos/standing.json']) {
    await writeFile(join(from, name), `all of ${name}`)
  }

  await writeFile(join(from, 'combos/old.json'), 'a combo of the game it comes from')
  await writeFile(join(to, 'save.bin.br'), 'all')
  await copyGame(from, to)

  expect(await readFile(join(to, 'save.bin.br'), 'utf8')).toBe('all of save.bin.br')
  expect(await readFile(join(to, 'art/sheets/one.webp'), 'utf8')).toBe('all of art/sheets/one.webp')
  expect(await readdir(join(to, 'combos'))).toEqual(['standing.json'])

  await rm(folder, { recursive: true })
})

describe('the windows of a set of timings', () => {
  const timings = [
    [4, 6],
    [4, 7],
    [4, 8],
    [5, 7],
    [9, 9],
    [9, 12],
    [9, 13],
  ]

  const windows = windowsOf(timings)

  test('each depends on the presses before it, and there is one for every stretch', () => {
    expect(windows).toEqual([
      [
        { after: [], first: 4, last: 5 },
        { after: [], first: 9, last: 9 },
      ],
      [
        { after: [4], first: 6, last: 8 },
        { after: [5], first: 7, last: 7 },
        { after: [9], first: 9, last: 9 },
        { after: [9], first: 12, last: 13 },
      ],
    ])
  })

  test('the tightest is the one that leaves the least', () => {
    expect(tightestOf(windows, [4, 7])).toBe(2)
    expect(tightestOf(windows, [9, 12])).toBe(1)
  })
})

describe('recording a combo', () => {
  const wanted: Wanted = {
    id: 'sword-dlight-jump-sair',
    weapon: 'Sword',
    damage: 0,
    inputs: ['dlight', 'jump', 'sair'],
    moves: ['dlight', 'sair'],
  }

  const record = (what = wanted) => recordCombo(fakeFight(), what, () => {})
  const problemsOf = (combo: ComboFile) => [...checkCombo(fakeFight(), combo)]
  const recorded = record()

  test('finds when each press may fall and at which damages it is true', () => {
    expect(recorded.openerHitAt).toBe(OPENER_AT + HIT_AFTER_STEPS)
    expect(recorded.windows[0]).toEqual([{ after: [], first: 4, last: 9 }])
    expect(recorded.windows[1].at(2)).toEqual({ after: [6], first: 6, last: 9 })
    expect(recorded.trueAt).toEqual([0, 10, 20, 30, 40, 50])
  })

  test('what it recorded holds', () => {
    expect(problemsOf(recorded)).toEqual([])
  })

  test('stops when nothing holds against everyone', () => {
    expect(() => record({ ...wanted, damage: 90 })).toThrow('no timing holds against everyone at 90%')
  })

  test('the check names the damage, the press and the opponent that broke', () => {
    const [first, [after4, ...others]] = recorded.windows
    const wide = { ...recorded, windows: [first, [{ ...after4, last: 10 }, ...others]] }
    const narrow = { ...recorded, windows: [first, [{ ...after4, last: 8 }, ...others]] }

    expect(problemsOf(wide)).toEqual(["at 0%, sair after 4: step 10 doesn't hold against one who dodges on the spot"])

    expect(problemsOf(narrow)).toEqual(['at 0%, sair after 4: step 9 holds as well'])
  })

  test('the check tells of an opener that never hits, and goes on', () => {
    const problems = problemsOf({ ...recorded, inputs: ['jump', 'jump', 'gravity cancel'] })

    expect(problems).toContain(`its opener doesn't hit last at step ${recorded.openerHitAt}`)
    expect(problems).toContain("at 0%, pressed at 24, 32, 34, it doesn't hold against one who stands")
  })

  test('the check plays every damage and the recording again', () => {
    const [proof] = recorded.provenAt
    const more = { trueAt: [...recorded.trueAt, 60], provenAt: [...recorded.provenAt, { ...proof, damage: 60 }] }
    const [opener, jump, sair] = recorded.presses

    expect(problemsOf({ ...recorded, ...more })).toEqual([
      expect.stringMatching(/^at 60%, pressed at .*, it doesn't hold against one who stands$/),
    ])

    expect(problemsOf({ ...recorded, trueAt: [0] })).toEqual([
      expect.stringMatching(/^it says true at 0, with a proof/),
    ])

    expect(problemsOf({ ...recorded, looks: recorded.looks.slice(1) })).toEqual(['its presses give another recording'])

    expect(problemsOf({ ...recorded, presses: [opener, { ...jump, until: jump.until + 9 }, sair] })).toEqual([
      "its presses aren't those of its inputs",
    ])
  })

  test('the check finds a window that begins too late, one that is gone, and a wrong count', () => {
    const [[jumps], sairs] = recorded.windows
    const [after4, ...others] = sairs
    const late = { ...recorded, windows: [[jumps], [{ ...after4, first: after4.first + 1 }, ...others]] }
    const gone = { ...recorded, windows: [[jumps], others] }
    const [, jumpAt] = recorded.presses.map(({ at }) => at - recorded.openerHitAt)
    const elsewhere = sairs.filter(({ after }) => after[0] !== jumpAt)

    expect(problemsOf(late)).toEqual([`at 0%, sair after 4: step ${after4.first} holds as well`])
    expect(problemsOf(gone)).toEqual(['at 0%, jump: step 4 has no window after it'])

    expect(problemsOf({ ...recorded, windows: [[jumps], elsewhere] })).toEqual([
      'its recording is pressed outside its own windows',
      `at 0%, jump: step ${jumpAt} has no window after it`,
    ])

    expect(problemsOf({ ...recorded, openerHitAt: recorded.openerHitAt + 1 })).toContain(
      `its opener doesn't hit last at step ${recorded.openerHitAt + 1}`,
    )
  })

  test('the list has the weapons in the order of the game, then what works earliest, then what is easiest', () => {
    const one = (id: string, change: Partial<ComboFile>): ComboFile => ({ ...recorded, id, ...change })
    const tight = [[{ after: [], first: 0, last: 9 }], [{ after: [], first: 0, last: 0 }]]

    const list = listOf(
      [
        one('hammer', { weapon: 'Hammer' }),
        one('later', { trueAt: [50] }),
        one('tight', { windows: tight }),
        one('easy', {}),
      ],
      readAbout(ABOUT),
    )

    expect(list.map(({ id }) => id)).toEqual(['easy', 'tight', 'later', 'hammer'])
    expect(list[0]).toEqual({ id: 'easy', weapon: 'Sword', inputs: wanted.inputs, trueAt: recorded.trueAt })
  })
})
