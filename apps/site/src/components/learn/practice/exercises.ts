// the exercises of the page. how each is played and judged is in the game's files and packages/game-player
export type ExerciseId = 'recover' | 'punish' | 'dodge-read'

export type Exercise = { id: ExerciseId; name: string; line: string; theyDo: string }

// in the order a player needs them
export const exercises: [Exercise, ...Exercise[]] = [
  { id: 'recover', name: 'Get back', line: 'Jump, jump, Rec. Not all at once.', theyDo: 'Stand still' },
  { id: 'punish', name: 'Punish the sig', line: 'Let it miss. Hit before they can move.', theyDo: 'dSig out of reach' },
  { id: 'dodge-read', name: 'Catch the dodge', line: 'They dodge out. Hit them when it ends.', theyDo: 'Dodge away' },
]

export const exerciseOf = (id: string | undefined) => exercises.find((exercise) => exercise.id === id)

export function exerciseAfter({ id }: Exercise): Exercise {
  const index = exercises.findIndex((exercise) => exercise.id === id)

  return exercises[index + 1] ?? exercises[0]
}
