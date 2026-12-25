// something to practise that isn't a combo: a start in the game, somebody who does one thing, and a rule that says when it
// is done. the file holds presses for the start, never the game's memory
import type { Button, Press } from '@brawltome/game-core'
import type { Recorded } from '../combo/combo'
import { fetchJson } from '../fetch-json'
import { GAME_FILES, gameFileUrl } from '../game/game-files'
import type { ExerciseOpponent } from './opponents'
import type { RuleName } from './rules'

// what the game's thread needs of it
export type ExerciseSetup = {
  // played unseen from the game's own start
  start: { presses: Press[]; steps: number }
  opponent: ExerciseOpponent
  rule: RuleName
  // the steps after the start it is decided in at the latest
  withinSteps: number
}

export type Exercise = Recorded &
  ExerciseSetup & {
    // what is held for each input. a jump back to the stage goes the other way than one of a combo
    buttons: Button[][]
    // how long a try stands still at its start, unless something is pressed. for a start in mid-air
    stillMs: number
  }

function isExercise(value: unknown): value is Exercise {
  return typeof value === 'object' && value !== null && 'rule' in value && 'start' in value && 'looks' in value
}

export async function loadExercise(gameUrl: string, id: string): Promise<Exercise> {
  const url = gameFileUrl(gameUrl, `${GAME_FILES.exercises}${id}.json`)
  const exercise = await fetchJson(url)

  if (!isExercise(exercise)) {
    throw new Error(`${url} holds no exercise`)
  }

  return exercise
}
