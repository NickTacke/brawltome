// records the exercises for a game's address, and plays every try at them again in the real game
//   bun scripts/record-exercises.ts <folder>
//   bun scripts/record-exercises.ts --check <folder>
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Button, Game, Look, Press } from '@brawltome/game-core'
import { openGame } from '@brawltome/game-core'
import { folderFiles } from '@brawltome/game-core/node'
import type { Exercise } from '../src/exercise/exercise'
import { createExerciseRun } from '../src/exercise/exercise-run'
import type { Try, WantedExercise } from './exercises/wanted'
import { WANTED } from './exercises/wanted'

const litSteps = 3
// how long the recording goes on once it is done
const afterSteps = 40

// the opponent's waits, from the shortest to the longest. an answer comes as much later
const waits = [0, 0.25, 0.5, 0.75, 1]
const waitSteps = 60

const heldAt = (presses: Press[], step: number): Button[] =>
  presses.filter(({ at, until = at }) => step >= at && step < until).flatMap(({ buttons }) => [...buttons])

const laterBy = (presses: Press[], steps: number): Press[] =>
  presses.map(({ buttons, at, until = at }) => ({ buttons, at: at + steps, until: until + steps }))

function playTry(game: Game, wanted: WantedExercise, presses: Press[], wait = 0) {
  const run = createExerciseRun(game, { ...wanted, exercise: wanted }, () => wait)
  const looks: Look[] = [run.moment().look]
  let said: string | undefined
  let stepsLeft = afterSteps

  for (let step = 0; step < wanted.withinSteps && stepsLeft > 0; step++) {
    run.step({ buttons: heldAt(presses, step), isNeutralFirst: true })
    looks.push(run.moment().look)
    said ??= run.verdict()?.text
    stepsLeft -= said === undefined ? 0 : 1
  }

  return { said, looks }
}

const problemOf = (wanted: WantedExercise, { name, says }: Try, said: string | undefined) =>
  said === says ? [] : [`${wanted.id}, ${name}: said ${said ?? 'nothing'}, not ${says}`]

function checkExercise(game: Game, wanted: WantedExercise): string[] {
  const problems = wanted.tries.flatMap((one) =>
    problemOf(wanted, one, playTry(game, wanted, one.presses, one.draw).said),
  )

  if (wanted.opponent !== 'dSig out of reach') {
    return problems
  }

  const [answer] = wanted.tries

  return waits
    .flatMap((wait) => {
      const { said } = playTry(game, wanted, laterBy(answer.presses, wait * waitSteps), wait)

      return problemOf(wanted, { ...answer, name: `${answer.name}, after ${wait * waitSteps} more` }, said)
    })
    .concat(problems)
}

function recordExercise(game: Game, wanted: WantedExercise): Exercise {
  const { answer, tries, ...setup } = wanted

  return {
    ...setup,
    inputs: answer.map(({ input }) => input),
    buttons: answer.map(({ buttons }) => buttons),
    presses: answer.map(({ at }) => ({ at, until: at + litSteps })),
    looks: playTry(game, wanted, tries[0].presses, tries[0].draw).looks,
  }
}

const isCheck = process.argv[2] === '--check'
const folder = process.argv.at(isCheck ? 3 : 2)

if (!folder) {
  throw new Error('record-exercises.ts [--check] <folder>')
}

const game = await openGame(folderFiles(folder))

for (const wanted of WANTED) {
  const problems = checkExercise(game, wanted)

  if (problems.length > 0) {
    throw new Error(problems.join('\n'))
  }

  console.info(`${wanted.id}: ${wanted.tries.length} tries hold`)

  if (!isCheck) {
    await mkdir(join(folder, 'exercises'), { recursive: true })
    await writeFile(join(folder, 'exercises', `${wanted.id}.json`), JSON.stringify(recordExercise(game, wanted)))
  }
}
