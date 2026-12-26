// the exercises of the page. how each is played and judged is in the game's files and packages/game-player
export type ExerciseId = 'recover' | 'punish' | 'dodge-read'

// what they do, from the easiest. each is an exercise of its own in the game's files
export type They = { value: string; label: string }

export type Exercise = { id: ExerciseId; name: string; line: string; they: [They, ...They[]] }

// in the order a player needs them
export const exercises: [Exercise, ...Exercise[]] = [
  {
    id: 'recover',
    name: 'Get back',
    line: 'Jump, jump, Rec. Not all at once.',
    they: [{ value: 'recover', label: 'Stand still' }],
  },
  {
    id: 'punish',
    name: 'Punish the sig',
    line: 'Let it miss, run in. dLight, then Rec.',
    they: [{ value: 'punish', label: 'dSig out of reach' }],
  },
  {
    id: 'dodge-read',
    name: 'Catch the dodge',
    line: 'sLight has no true follow-up. Hit them when the dodge ends.',
    they: [
      { value: 'dodge-read', label: 'Dodge away' },
      { value: 'dodge-read-any', label: 'Dodge any way' },
    ],
  },
]

export const exerciseOf = (id: string | undefined) => exercises.find((exercise) => exercise.id === id)

export function exerciseAfter({ id }: Exercise): Exercise {
  const index = exercises.findIndex((exercise) => exercise.id === id)

  return exercises[index + 1] ?? exercises[0]
}
