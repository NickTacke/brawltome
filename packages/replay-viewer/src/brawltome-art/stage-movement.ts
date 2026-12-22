// how a moving platform of the level moves, as the map file has it: one round of the platform's origin and turn, which
// repeats for the whole match

// [step, x, y, rotation], in level units and degrees, straight from one key to the next
type MovementKey = [number, number, number, number]

// the first key is at step 0 and the last at periodSteps
export type Movement = { periodSteps: number; keys: MovementKey[] }

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const isKey = (value: unknown): value is MovementKey =>
  Array.isArray(value) && value.length === 4 && value.every(isNumber)

// whether the keys run from 0 to the end of the round, each later than the one before
function isWholeRound(keys: MovementKey[], periodMs: number): boolean {
  const isInOrder = keys.every(([timeMs], index) => index === 0 || timeMs > keys[index - 1][0])

  return keys.length >= 2 && isInOrder && keys[0][0] === 0 && keys.at(-1)?.[0] === periodMs
}

// the map file comes off the network, so a movement that isn't the shape the format promises is none, and its pieces
// stay where the match starts them. the file counts milliseconds, a match counts steps
export function movementOf(value: unknown, stepMs: number): Movement | undefined {
  if (!isRecord(value)) {
    return undefined
  }

  const { periodMs, keys } = value

  if (!isNumber(periodMs) || !Array.isArray(keys) || !keys.every(isKey) || !isWholeRound(keys, periodMs)) {
    return undefined
  }

  return {
    periodSteps: periodMs / stepMs,
    keys: keys.map(([timeMs, x, y, rotation]) => [timeMs / stepMs, x, y, rotation]),
  }
}

const radiansOf = (degrees: number) => (degrees * Math.PI) / 180

// moves the canvas as the platform has moved by a step, so what is drawn next where the match starts it lands where
// the platform has it: turned about the platform's origin, and carried along with it. a page that draws the stage
// itself may still leave the step out, and then the platform stays put
export function moveWithPlatform(ctx: CanvasRenderingContext2D, movement: Movement, step: number): void {
  if (!Number.isFinite(step)) {
    return
  }

  const { periodSteps, keys } = movement
  const inRound = step % periodSteps

  const nextIndex = Math.max(
    1,
    keys.findIndex(([keyStep]) => keyStep > inRound),
  )

  const from = keys[nextIndex - 1]
  const to = keys[nextIndex]
  const share = (inRound - from[0]) / (to[0] - from[0])
  const mix = (part: 1 | 2 | 3) => from[part] + (to[part] - from[part]) * share
  const [, startX, startY, startRotation] = keys[0]

  ctx.translate(mix(1), mix(2))
  ctx.rotate(radiansOf(mix(3) - startRotation))
  ctx.translate(-startX, -startY)
}
