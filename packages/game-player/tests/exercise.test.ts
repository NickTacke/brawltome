import { afterEach, expect, spyOn, test } from 'bun:test'
import { loadExercise } from '../src/exercise/exercise'

const exercise = {
  id: 'recover',
  weapon: 'Sword',
  damage: 0,
  start: { presses: [], steps: 130 },
  stillMs: 500,
  opponent: 'stands',
  rule: 'back on the stage',
  withinSteps: 700,
  inputs: ['jump'],
  buttons: [['left', 'jump']],
  presses: [{ at: 8, until: 11 }],
  looks: [],
}

let fetching: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>

const loadFrom = (file: unknown) => {
  fetching = spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(file))

  return loadExercise('http://game.test/', 'recover')
}

afterEach(() => fetching.mockRestore())

test('loads an exercise by its id', async () => {
  expect(await loadFrom(exercise)).toMatchObject({ id: 'recover', rule: 'back on the stage' })
  expect(fetching.mock.lastCall?.[0]).toBe('http://game.test/exercises/recover.json')
})

test('a file with a rule or an opponent nobody knows, or without its times, is no exercise', async () => {
  const { stillMs: _, ...timeless } = exercise

  for (const file of [{ ...exercise, rule: 'win' }, { ...exercise, opponent: 'toString' }, timeless, null]) {
    await expect(loadFrom(file)).rejects.toThrow('holds no exercise')
    fetching.mockRestore()
  }
})
