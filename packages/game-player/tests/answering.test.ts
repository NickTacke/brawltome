import { describe, expect, mock, spyOn, test } from 'bun:test'
import type { Button, Game, GameEvent } from '@brawltome/game-core'
import { GameStopped } from '@brawltome/game-core'
import type { ExerciseSetup } from '../src/exercise/exercise'
import { createAnswering } from '../src/game/answering'
import type { Answer, Setup } from '../src/game/messages'
import { attack, knockedOut, momentAt } from './support/look'

const setup: Setup = { weapon: 'Hammer', damage: 60, opponent: 'stands' }

// a game that counts its steps, and stops when a test says so
function fakeGame() {
  const held: Button[][] = []
  const events: GameEvent[] = []
  let step = 0
  let stopsWith: Error | undefined

  const next = () => {
    if (stopsWith) {
      throw stopsWith
    }

    step++

    return momentAt(
      step,
      {},
      events.filter((event) => event.step === step),
    )
  }

  const game = {
    about: { format: 1, patch: '11.00', steps: 8700, players: [] },
    reset: mock(() => {
      stopsWith = undefined
      step = 0

      return next()
    }),
    give: mock(),
    hold: (slot, buttons) => {
      if (slot === 1) {
        held.push([...buttons])
      }
    },
    step: next,
    restart: mock(async () => {}),
    close: mock(),
  } satisfies Game

  return {
    game,
    held,
    events,
    stopWith: (error: Error) => {
      stopsWith = error
    },
  }
}

async function opened() {
  const fake = fakeGame()
  const said: Answer[] = []

  const answer = createAnswering({
    open: async () => fake.game,
    say: (one) => {
      said.push(one)
    },
  })

  await answer({ kind: 'open', gameUrl: 'http://game.test/' })
  await answer({ kind: 'setup', setup, turn: 1 })

  const picture = (at: number, ...buttons: Button[]) =>
    answer({ kind: 'picture', at, held: { buttons, tapped: [], isNeutralFirst: true }, speed: 1, turn: 1 })

  return { ...fake, answer, picture, said }
}

test('a start over gives its first moment, for no picture', async () => {
  const { game, said } = await opened()

  expect(said).toMatchObject([{ kind: 'ready' }, { kind: 'stepped', turn: 1, at: null, moment: { step: 1 } }])
  expect(game.reset).toHaveBeenLastCalledWith({ 1: { weapon: 'Hammer' }, 2: { damage: 60 } })
})

test('says how much of the game is in before it is ready', async () => {
  const said: Answer[] = []

  const answer = createAnswering({
    open: async (_gameUrl, onLoaded) => {
      onLoaded(40)

      return fakeGame().game
    },
    say: (one) => {
      said.push(one)
    },
  })

  await answer({ kind: 'open', gameUrl: 'http://game.test/' })
  expect(said).toEqual([{ kind: 'loading', percent: 40 }, { kind: 'ready' }])
})

test('every picture is answered, also one no step is due at', async () => {
  const { picture, said } = await opened()

  await picture(1000)
  await picture(1004)
  await picture(1040)

  expect(said.slice(2)).toMatchObject([
    { kind: 'stepped', at: 1000, moment: { step: 2 } },
    { kind: 'waited', turn: 1 },
    { kind: 'stepped', at: 1040, moment: { step: 4 } },
  ])
})

test('a picture of several steps has the events of each', async () => {
  const { events, picture, said } = await opened()

  events.push(attack(3, 'SwordAirSide'))
  await picture(1000)
  await picture(1048)

  expect(said.at(-1)).toMatchObject({ moment: { step: 5, events: [] }, events: [{ step: 3, type: 'attack' }] })
})

test('a picture has the presses of its steps, each with the step it went in on', async () => {
  const { picture, said } = await opened()

  await picture(1000, 'right')
  expect(said.at(-1)).toMatchObject({ presses: [] })

  // the second of the two steps has nothing new
  await picture(1032, 'right', 'light')
  expect(said.at(-1)).toMatchObject({ presses: [{ step: 3, buttons: ['light'], held: ['right', 'light'] }] })

  await picture(1048, 'jump', 'right', 'light')
  expect(said.at(-1)).toMatchObject({ presses: [{ step: 5, buttons: ['jump'] }] })
})

test('a press that goes in on a later step of a picture has that step', async () => {
  const { answer, picture, said } = await opened()

  await picture(1000, 'light')

  // let go and pressed again since, so it is up for the first step
  await answer({
    kind: 'picture',
    at: 1032,
    held: { buttons: ['light'], tapped: ['light'], isNeutralFirst: true },
    speed: 1,
    turn: 1,
  })

  expect(said.at(-1)).toMatchObject({
    moment: { step: 4 },
    presses: [{ step: 4, buttons: ['light'], held: ['light'] }],
  })
})

test('another damage goes on where they are, without an answer', async () => {
  const { answer, game, picture, said } = await opened()

  game.reset.mockClear()
  await answer({ kind: 'change', setup: { ...setup, damage: 120 }, turn: 1 })
  expect(said).toHaveLength(2)

  await picture(1000)
  expect(said.at(-1)).toMatchObject({ kind: 'stepped', moment: { step: 2 } })
  expect(game.reset).not.toHaveBeenCalled()
})

test('a press between two steps is held for one', async () => {
  const { picture, held } = await opened()

  await picture(1000)
  await picture(1004, 'light')
  await picture(1008)
  await picture(1017)
  await picture(1033)

  expect(held).toEqual([[], ['light'], []])
})

test('a crash is told of and the game starts over, and a finished match only starts over', async () => {
  const { game, picture, said, stopWith } = await opened()

  stopWith(new GameStopped('crashed', 'the game crashed: unreachable'))
  await picture(1000)

  expect(game.restart).toHaveBeenCalledTimes(1)

  expect(said.slice(2)).toMatchObject([
    { kind: 'crashed', error: 'the game crashed: unreachable', turn: 1 },
    { kind: 'stepped', at: null, moment: { step: 1 } },
  ])

  stopWith(new GameStopped('over', 'the match is over'))
  await picture(1016)

  expect(game.restart).toHaveBeenCalledTimes(1)
  expect(said.slice(4)).toMatchObject([{ kind: 'stepped', at: null }])
})

describe('an exercise', () => {
  const exercise: ExerciseSetup = {
    start: { presses: [], steps: 4 },
    opponent: 'stands',
    rule: 'back on the stage',
    withinSteps: 50,
  }

  test('is judged, and says so with the step it is decided on', async () => {
    const { answer, game, picture, said } = await opened()

    const fallen = {
      ...momentAt(6),
      players: { 1: { ...momentAt(6).players[1], ...knockedOut }, 2: momentAt(6).players[2] },
    }

    await answer({ kind: 'setup', setup: { ...setup, exercise }, turn: 1 })
    expect(said.at(-1)).toMatchObject({ kind: 'stepped', at: null, moment: { step: 5 } })

    spyOn(game, 'step').mockReturnValueOnce(fallen)
    await picture(1000)
    expect(said.at(-1)).toMatchObject({ verdict: { text: 'Fell with a jump left' } })
  })

  test('begins again when the game crashes on the way to its start', async () => {
    const { answer, game, said } = await opened()
    const crash = new GameStopped('crashed', 'the game crashed: unreachable')

    spyOn(game, 'step').mockImplementationOnce(() => {
      throw crash
    })

    await answer({ kind: 'setup', setup: { ...setup, exercise }, turn: 1 })

    // at its start, which free play has none of
    expect(said.slice(2)).toMatchObject([{ kind: 'crashed' }, { kind: 'stepped', at: null, moment: { step: 5 } }])
  })
})

test('a game that keeps crashing stops, and one that plays on in between does not', async () => {
  const { game, picture, said, stopWith } = await opened()
  const crashed = new GameStopped('crashed', 'the game crashed: unreachable')

  const crash = async (at: number) => {
    stopWith(crashed)
    await picture(at)
  }

  await crash(1000)
  await crash(1016)

  for (let at = 1032; at < 1032 + 700 * 16; at += 16) {
    await picture(at)
  }

  await crash(20_000)
  await crash(20_016)
  expect(game.restart).toHaveBeenCalledTimes(4)
  expect(said.at(-1)).toMatchObject({ kind: 'stepped', at: null })

  await crash(20_032)
  expect(game.restart).toHaveBeenCalledTimes(4)
  expect(said.at(-1)).toEqual({ kind: 'stopped', error: 'the game crashed: unreachable' })
})

test('a game that can not start again stops', async () => {
  const { game, picture, said, stopWith } = await opened()

  game.restart.mockRejectedValueOnce(new Error('no memory left'))
  stopWith(new GameStopped('crashed', 'the game crashed: unreachable'))
  await picture(1000)

  expect(said.slice(2)).toEqual([
    { kind: 'crashed', error: 'the game crashed: unreachable', turn: 1 },
    { kind: 'stopped', error: 'no memory left' },
  ])
})

test('a game that does not open says so once, whatever is asked after', async () => {
  const said: Answer[] = []

  const answer = createAnswering({
    open: () => Promise.reject(new Error('load save.bin: 404')),
    say: (one) => {
      said.push(one)
    },
  })

  await answer({ kind: 'open', gameUrl: 'http://game.test/' })

  expect(said).toEqual([{ kind: 'stopped', error: 'load save.bin: 404' }])
})
