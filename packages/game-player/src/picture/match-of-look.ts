// one step of the game as a match the drawing takes

import type { Look } from '@brawltome/game-core'
import type { Match, PlayerInfo } from '@brawltome/match-drawing'
import { prepareMatch, withPlayers } from '@brawltome/match-drawing'
import type {
  LineObject,
  ReplayLook,
  ReplayObject,
  ReplayPlayerState,
  ReplayTimelineInput,
} from '@brawltome/replay-core'
import { STEP_MS } from '../game/pace'
import type { ArtNames } from './about-game'

type AnimationRun = ReplayPlayerState['animation'][number]
type Name = [string, string]

// a weapon lies about from the match's start, which only free play has a use for
const crateClass = 'a__AnimationWeaponCrate'

const keyOf = ([animationClass, name]: Name) => `${animationClass} ${name}`

function lookOf({ customArt, colorSwaps }: NonNullable<Look['objectLooks']>[number]): ReplayLook {
  return {
    customArt: customArt.map(([file, name, artType, right]) => ({ file, name, artType, right: right === true })),
    colorSwaps: colorSwaps.map(([from, to, artType]) => ({ from, to, artType })),
  }
}

// a step numbers its animations by itself, and the art has its own numbers. drawing by the step's own would show
// whatever animation the art has there, such as another weapon's
function numbersOf(names: Name[]) {
  const numbers = new Map(names.map((name, index) => [keyOf(name), index]))

  return (name: Name): number | undefined => numbers.get(keyOf(name))
}

// the same goes for the ways an object is drawn: a thrown hammer's number would be the sword's art
function lookNumbersOf(looks: ReplayLook[]) {
  const numbers = new Map(looks.map((look, index) => [JSON.stringify(look), index]))

  return (look: ReplayLook): number | undefined => numbers.get(JSON.stringify(look))
}

// an animation without art keeps the picture before it
function renumbered(run: AnimationRun, number: number | undefined, before: AnimationRun | undefined): AnimationRun {
  const [step, index, frame, framesPerStep] = run

  if (index === null) {
    return run
  }

  if (number !== undefined) {
    return [step, number, frame, framesPerStep]
  }

  return before ? [step, before[1], before[2], before[3]] : [step, null, 0, 0]
}

export type MatchOptions = {
  // the step before it, for a player whose animation has no art
  before?: Match
  // whether the weapons on the ground show
  hasCrates?: boolean
}

export function createLookReader(names: ArtNames, players: PlayerInfo[]) {
  const playerNumber = numbersOf(names.animations)
  const objectNumber = numbersOf(names.objectAnimations)
  const objectLooks = names.objectLooks.map(lookOf)
  const lookNumber = lookNumbersOf(objectLooks)
  const animations = names.animations.map(([animationClass, name]) => ({ class: animationClass, name }))
  const objectAnimations = names.objectAnimations.map(([animationClass, name]) => ({ class: animationClass, name }))

  const matchFrom = (source: ReplayTimelineInput): Match => ({
    ...withPlayers(prepareMatch(source), players),
    bounds: names.cameraBounds,
  })

  // an object the art doesn't have is left out
  const objectOf = (
    object: LineObject,
    { objectAnimations: own = [], objectLooks: ownLooks = [] }: Look,
  ): ReplayObject[] => {
    const numbers = object.animation.map(([, index]) => (index === null ? null : objectNumber(own[index])))
    const look = object.look === undefined ? undefined : lookNumber(lookOf(ownLooks[object.look]))
    const hasLook = look !== undefined || object.look === undefined

    if (numbers.includes(undefined) || !hasLook) {
      return []
    }

    const animation = object.animation.map(([step, , frame, framesPerStep], run): AnimationRun => {
      return [step, numbers[run] ?? null, frame, framesPerStep]
    })

    return [{ ...object, look, animation }]
  }

  const stateOf = (look: Look, slot: string, before: Match | undefined): ReplayPlayerState => {
    const state = look.state[slot]
    const last = before?.source.state.find((own) => own.slot === Number(slot))?.animation.at(-1)

    const animation = state.animation.map((run) =>
      renumbered(run, run[1] === null ? undefined : playerNumber(look.animations[run[1]]), last),
    )

    return { ...state, slot: Number(slot), animation }
  }

  const matchOf = (look: Look, { before, hasCrates = false }: MatchOptions = {}): Match => {
    const { every, ...tracks } = look.positions
    const objects = (look.objects ?? []).filter((object) => hasCrates || object.class !== crateClass)

    return matchFrom({
      stepMs: STEP_MS,
      startStep: look.startStep,
      endStep: look.endStep,
      stepZeroTime: look.stepZeroTime,
      events: [],
      stage: null,
      animations,
      objectAnimations,
      objectLooks,
      objects: objects.flatMap((object) => objectOf(object, look)),
      state: Object.keys(look.state).map((slot) => stateOf(look, slot, before)),
      positions: {
        every,
        slots: Object.entries(tracks).flatMap(([slot, track]) =>
          typeof track === 'number' ? [] : [{ slot: Number(slot), ...track }],
        ),
      },
    })
  }

  return { matchOf, matchFrom }
}

export type LookReader = ReturnType<typeof createLookReader>
