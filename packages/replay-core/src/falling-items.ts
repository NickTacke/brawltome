// a weapon in the air turns over and over: the game starts its Fall animation again whenever it plays out. the parser
// holds the last frame there instead, so the turns it left out are put back here. no Node APIs

type AnimationRun = [step: number, animation: number | null, frame: number, framesPerStep: number]

const FALL = 'Fall'

// the turns from a step the art stands still at to the step it changes, each a whole play of the animation
function turnsBetween(held: AnimationRun, framesPerStep: number, end: number): AnimationRun[] {
  const [start, animation, lastFrame] = held
  const stepsATurn = Math.ceil((lastFrame + 1) / framesPerStep)
  const turns: AnimationRun[] = []

  for (let step = start; step < end; step += stepsATurn) {
    turns.push([step, animation, 0, framesPerStep])
  }

  return turns
}

// keepTurning gives an object's animation with every turn of a fall in it. `to` is the first step it isn't drawn
export function keepTurning(
  runs: AnimationRun[],
  to: number,
  nameOf: (animation: number) => string | undefined,
): AnimationRun[] {
  const isHeldFall = (run: AnimationRun, before: AnimationRun | undefined) =>
    run[3] === 0 && run[1] !== null && run[1] === before?.[1] && before[3] > 0 && nameOf(run[1]) === FALL

  if (!runs.some((run, index) => isHeldFall(run, runs[index - 1]))) {
    return runs
  }

  return runs.flatMap((run, index) => {
    const before = runs[index - 1]

    return before && isHeldFall(run, before) ? turnsBetween(run, before[3], runs[index + 1]?.[0] ?? to) : [run]
  })
}
