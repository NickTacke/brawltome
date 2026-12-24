import { describe, expect, mock, test } from 'bun:test'
import type { Moment } from '../src'
import { openGame, play } from '../src'
import { PIECE_BYTES } from '../src/game-files'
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

  test('gives a player a weapon or damage halfway through', async () => {
    const game = await openGame(tinyFiles().files)

    game.reset()
    game.give(1, { weapon: 'Hammer' })
    expect(told(game.step())).toBe('step 2, one 0, two 0, hurt 0, with H, read 9')

    game.give(2, { damage: 5 })
    expect(told(game.step())).toBe('step 3, one 0, two 0, hurt 5, with H, read 9')

    // the one the match began with too, which a reset has no need to set
    game.give(1, { weapon: 'Sword' })
    expect(told(game.step())).toContain('with S')
    expect(() => game.give(2, { weapon: 'Bow' })).toThrow('Cassidy has no Bow here')
  })

  test('throws once the match is over, and a reset or a restart goes on', async () => {
    const game = await openGame(tinyFiles().files)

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
    const game = await openGame(tinyFiles({ stopsWith: 'TypeError: null' }).files)

    const playOn = () => {
      for (let step = 0; step <= STEPS; step++) {
        game.step()
      }
    }

    game.reset()
    expect(playOn).toThrow(expect.objectContaining({ reason: 'crashed', message: 'the game crashed: TypeError: null' }))
  })

  test('that crashed says so until a restart', async () => {
    let isOffline = true

    const readPiece = () => {
      if (isOffline) {
        throw new Error('no connection')
      }

      return new Uint8Array(PIECE_BYTES).fill(48)
    }

    const game = await openGame(tinyFiles({ readPiece }).files)
    const crashed = expect.objectContaining({ reason: 'crashed', message: 'the game crashed: no connection' })

    expect(() => game.reset()).toThrow(crashed)
    isOffline = false
    expect(() => game.reset()).toThrow(crashed)
    expect(() => game.hold(1, ['down'])).toThrow(crashed)

    await game.restart()
    expect(told(game.reset())).toContain('step 1,')
  })

  test('that is closed lets go of its files and does nothing more', async () => {
    const { files } = tinyFiles()
    const game = await openGame(files)
    const closed = expect.objectContaining({ reason: 'closed' })

    game.close()

    expect(files.close).toHaveBeenCalledTimes(1)
    expect(() => game.reset()).toThrow(closed)
    await expect(game.restart()).rejects.toThrow('the game was closed')
  })

  test('has no weapon but the ones in its files', async () => {
    const game = await openGame(tinyFiles().files)

    expect(() => game.reset({ 1: { weapon: 'Bow' } })).toThrow('Bödvar has no Bow here, only Sword and Hammer')
  })
})

describe('the saved memory', () => {
  test('some fights need is in when the game opens', async () => {
    const { files, asked } = tinyFiles({ pack: 'more.bin' })
    const game = await openGame(files)

    expect(told(game.reset())).toContain('read 7')

    await game.restart()
    expect(told(game.reset())).toContain('read 7')
    expect(asked).toEqual([])
  })

  function openWithRest(readRest: (own: Promise<ArrayBuffer>) => Promise<ArrayBuffer>) {
    const { files, asked } = tinyFiles({ pack: 'rest.bin' })
    const read: typeof files.read = (file) => (file === 'rest.bin' ? readRest(files.read(file)) : files.read(file))

    return { opened: openGame({ ...files, read }, { retryAfterMs: [1] }), asked }
  }

  const noConnection = () => Promise.reject(new Error('no connection'))

  test('hardly any fight needs comes in while the game is on', async () => {
    const arrives = Promise.withResolvers<void>()
    const { opened, asked } = openWithRest((own) => arrives.promise.then(() => own))
    const game = await opened

    arrives.resolve()

    expect(await game.restIsIn).toBe(true)
    expect(told(game.reset())).toContain('read 7')

    await game.restart()
    expect(told(game.reset())).toContain('read 7')
    expect(asked).toEqual([])
  })

  test('that comes in during a restart is used after it', async () => {
    const arrives = Promise.withResolvers<void>()
    const { opened, asked } = openWithRest((own) => arrives.promise.then(() => own))
    const game = await opened
    const restarted = game.restart()

    arrives.resolve()
    await Promise.all([restarted, game.restIsIn])

    expect(told(game.reset())).toContain('read 7')
    expect(asked).toEqual([])
  })

  test('that failed is tried again', async () => {
    const readRest = mock((own: Promise<ArrayBuffer>) => own)

    readRest.mockImplementationOnce(noConnection)

    const { opened, asked } = openWithRest(readRest)
    const game = await opened

    expect(await game.restIsIn).toBe(true)
    expect(told(game.reset())).toContain('read 7')
    expect(asked).toEqual([])
  })

  test('that never comes in, or only in part, is asked for in pieces', async () => {
    for (const readRest of [noConnection, async (own: Promise<ArrayBuffer>) => (await own).slice(0, -1)]) {
      const { opened, asked } = openWithRest(readRest)
      const game = await opened

      expect(await game.restIsIn).toBe(false)
      expect(told(game.reset())).toContain('read 9')
      expect(asked).toHaveLength(1)
    }
  })

  test('is not tried again for a game that is closed', async () => {
    const readRest = mock(noConnection)
    const game = await openWithRest(readRest).opened

    game.close()

    expect(await game.restIsIn).toBe(false)
    expect(readRest).toHaveBeenCalledTimes(1)
  })
})

describe('the files', () => {
  const openWith = (about: unknown) => openGame(tinyFiles({ about }).files)

  test('of another format say so', async () => {
    await expect(openWith({ ...ABOUT, format: 3 })).rejects.toThrow('these are newer game files (format 3)')
    await expect(openWith({ patch: '11.00' })).rejects.toThrow("these files don't say what game they are")
  })

  test('that are not there fail once, whichever of them is told of first', async () => {
    const { files } = tinyFiles()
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

test('a script ends when the time of the match is up', async () => {
  const game = await openGame(tinyFiles().files)

  expect([...play(game, { presses: [], steps: 100 })]).toHaveLength(STEPS - 1)
})
