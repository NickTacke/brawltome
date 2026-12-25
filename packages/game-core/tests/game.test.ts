import { describe, expect, mock, test } from 'bun:test'
import type { GameFiles, Moment } from '../src'
import { openGame, play } from '../src'
import { ABOUT, FAILING_DAMAGE, STEPS, tinyFiles } from './support/tiny-game'

const told = (moment: Moment) => moment.events[0].type

describe('a game', () => {
  test('starts from the save and does as it is told', async () => {
    const game = await openGame(tinyFiles())

    expect(told(game.reset())).toBe('step 1, one 0, two 0, hurt 0, with S, opened 1')

    game.hold(1, ['down', 'left'])
    game.hold(2, ['up'], { isNeutralFirst: false })

    expect(told(game.step())).toBe('step 2, one 6, two 1, hurt 0, with S, opened 1')
  })

  test('forgets everything at a reset but what it starts with', async () => {
    const game = await openGame(tinyFiles())

    game.reset()
    game.hold(1, ['down'])
    game.step()

    expect(told(game.reset({ 1: { weapon: 'Hammer' }, 2: { damage: 5 } }))).toBe(
      'step 1, one 0, two 0, hurt 5, with H, opened 1',
    )

    // the button is pressed anew, though it was held before
    game.hold(1, ['down'])

    expect(told(game.step())).toContain('one 2')
    expect(told(game.reset())).toBe('step 1, one 0, two 0, hurt 0, with S, opened 1')
  })

  test('gives a player a weapon or damage halfway through', async () => {
    const game = await openGame(tinyFiles())

    game.reset()
    game.give(1, { weapon: 'Hammer' })
    expect(told(game.step())).toBe('step 2, one 0, two 0, hurt 0, with H, opened 1')

    game.give(2, { damage: 5 })
    expect(told(game.step())).toBe('step 3, one 0, two 0, hurt 5, with H, opened 1')

    // the one the match began with too, which a reset has no need to set
    game.give(1, { weapon: 'Sword' })
    expect(told(game.step())).toContain('with S')
    expect(() => game.give(2, { weapon: 'Bow' })).toThrow('Cassidy has no Bow here')
  })

  test('throws once the match is over, and a reset or a restart goes on', async () => {
    const game = await openGame(tinyFiles())

    const playOn = () => {
      for (let step = 0; step <= STEPS; step++) {
        game.step()
      }
    }

    game.reset()
    expect(playOn).toThrow(expect.objectContaining({ reason: 'over' }))
    expect(told(game.reset())).toContain('step 1,')

    expect(playOn).toThrow()
    await game.restart()
    expect(told(game.reset())).toContain('step 1,')
  })

  test('that stops for another reason than the end of its match has crashed', async () => {
    const game = await openGame(tinyFiles({ stopsWith: 'TypeError: null' }))

    const playOn = () => {
      for (let step = 0; step <= STEPS; step++) {
        game.step()
      }
    }

    game.reset()
    expect(playOn).toThrow(expect.objectContaining({ reason: 'crashed', message: 'the game crashed: TypeError: null' }))
  })

  test('that crashed says so until a restart', async () => {
    const game = await openGame(tinyFiles({ stopsWith: 'no such damage' }))
    const crashed = expect.objectContaining({ reason: 'crashed', message: 'the game crashed: no such damage' })

    game.reset()

    expect(() => game.give(2, { damage: FAILING_DAMAGE })).toThrow(crashed)
    expect(() => game.reset()).toThrow(crashed)
    expect(() => game.hold(1, ['down'])).toThrow(crashed)

    await game.restart()
    expect(told(game.reset())).toBe('step 1, one 0, two 0, hurt 0, with S, opened 1')
  })

  test('that is closed does nothing more', async () => {
    const files = tinyFiles()
    const game = await openGame(files)
    const closed = expect.objectContaining({ reason: 'closed' })

    game.close()

    expect(() => game.reset()).toThrow(closed)
    await expect(game.restart()).rejects.toThrow('the game was closed')
  })

  test('has no weapon but the ones in its files', async () => {
    const game = await openGame(tinyFiles())

    expect(() => game.reset({ 1: { weapon: 'Bow' } })).toThrow('Bödvar has no Bow here, only Sword and Hammer')
  })
})

describe('the files', () => {
  test('say how much of them is in, once for each whole percent', async () => {
    const files = tinyFiles()
    const told: number[] = []
    let pieces = 0

    // even the start of the save comes in more than one piece
    const inPieces: GameFiles = {
      ...files,
      read: async (file, onPiece) => {
        const whole = await files.read(file)

        for (let at = 0; onPiece && at < whole.byteLength; at += 3) {
          pieces++
          onPiece(new Uint8Array(whole.slice(at, at + 3)))
        }

        return whole
      },
    }

    await openGame(inPieces, { onLoaded: (percent) => told.push(percent) })

    expect(pieces).toBeGreaterThan(100)
    expect(told).toEqual([...new Set(told)].sort((one, other) => one - other))
    expect(told.length).toBeGreaterThan(90)
    expect(told.at(-1)).toBe(100)
  })

  const openWith = (about: unknown) => openGame(tinyFiles({ about }))

  test('of another format say so', async () => {
    await expect(openWith({ ...ABOUT, format: 4 })).rejects.toThrow('these are newer game files (format 4)')
    await expect(openWith({ patch: '11.00' })).rejects.toThrow("these files don't say what game they are")
  })

  test('that are not there fail once, whichever of them is told of first', async () => {
    const files = tinyFiles()
    const unhandled = mock()

    process.on('unhandledRejection', unhandled)

    const gone = openGame({
      ...files,
      read: async (file) => {
        await Bun.sleep(file === 'game.json' ? 0 : 5)
        throw new Error(`no ${file}`)
      },
    })

    await expect(gone).rejects.toThrow('no game.json')
    await Bun.sleep(20)
    process.off('unhandledRejection', unhandled)

    expect(unhandled).not.toHaveBeenCalled()
  })
})

test('a script holds each press for its steps and ends with them', async () => {
  const game = await openGame(tinyFiles())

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

test('a script ends when the time of the match is up', async () => {
  const game = await openGame(tinyFiles())

  expect([...play(game, { presses: [], steps: 100 })]).toHaveLength(STEPS - 1)
})
