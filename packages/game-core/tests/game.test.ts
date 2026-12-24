import { describe, expect, test } from 'bun:test'
import type { Moment } from '../src'
import { openGame, play } from '../src'
import { ABOUT, STEPS, tinyFiles } from './support/tiny-game'

const told = (moment: Moment) => moment.events[0].type

describe('a game', () => {
  test('starts from the save and does as it is told', async () => {
    const game = await openGame(tinyFiles().files)

    expect(told(game.reset())).toBe('step 1, one 0, two 0, hurt 0, with S, read 9')

    game.hold(1, ['down', 'left'])
    game.hold(2, ['up'], { isNeutralFirst: false })

    expect(told(game.step())).toBe('step 2, one 6, two 1, hurt 0, with S, read 9')
  })

  test('forgets everything at a reset but what it starts with', async () => {
    const game = await openGame(tinyFiles().files)

    game.reset()
    game.hold(1, ['down'])
    game.step()

    expect(told(game.reset({ 1: { weapon: 'Hammer' }, 2: { damage: 5 } }))).toBe(
      'step 1, one 0, two 0, hurt 5, with H, read 9',
    )

    // the button is pressed anew, though it was held before
    game.hold(1, ['down'])

    expect(told(game.step())).toContain('one 2')
    expect(told(game.reset())).toBe('step 1, one 0, two 0, hurt 0, with S, read 9')
  })

  test('throws once the match is over, and a reset or a restart goes on', async () => {
    const game = await openGame(tinyFiles().files)

    const playOn = () => {
      for (let step = 0; step <= STEPS; step++) {
        game.step()
      }
    }

    game.reset()
    expect(playOn).toThrow('the game stopped: no more steps')
    expect(told(game.reset())).toContain('step 1,')

    expect(playOn).toThrow()
    await game.restart()
    expect(told(game.reset())).toContain('step 1,')
  })

  test('has no weapon but the ones in its files', async () => {
    const game = await openGame(tinyFiles().files)

    expect(() => game.reset({ 1: { weapon: 'Bow' } })).toThrow('Bödvar has no Bow here, only Sword and Hammer')
  })
})

describe('the rest of the save', () => {
  test('is in when the game opens', async () => {
    const { files, asked } = tinyFiles({ hasRest: true })
    const game = await openGame(files)

    expect(told(game.reset())).toContain('read 7')
    expect(asked).toEqual([])
  })

  test('comes later for a game opened early, which asks for what it needs until then', async () => {
    const { files, asked } = tinyFiles({ hasRest: true })
    const game = await openGame(files, { isEarly: true })

    expect(told(game.reset())).toContain('read ')
    await Bun.sleep(0)
    game.takeRest(1000)
    expect(told(game.reset())).toContain('read 7')
    expect(asked.length).toBeLessThanOrEqual(1)
  })
})

describe('the files', () => {
  const openWith = (about: unknown) => openGame(tinyFiles({ about }).files)

  test('of another format say so', async () => {
    await expect(openWith({ ...ABOUT, format: 2 })).rejects.toThrow('these are newer game files (format 2)')
    await expect(openWith({ patch: '11.00' })).rejects.toThrow("these files don't say what game they are")
  })
})

test('a script holds each press for its steps and ends with them', async () => {
  const game = await openGame(tinyFiles().files)

  const presses = [
    { buttons: ['left'] as const, at: 0, until: 2 },
    { buttons: ['down'] as const, at: 1 },
    { buttons: ['up'] as const, at: 2, until: 3, slot: 2 as const },
  ]

  const held = [...play(game, { start: { 2: { damage: 3 } }, presses, steps: 4 })].map(told)

  // the last one is up with the bit that has it win over a side
  expect(held.map((line) => /one (.), two (.)/.exec(line)?.slice(1).join(''))).toEqual(['40', '60', '2Q', '20'])
  expect(held[0]).toContain('hurt 3')
})
