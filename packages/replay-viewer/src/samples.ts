import type { Match, OverlayName } from '@brawltome/match-drawing'
import { hurtboxesAt, launchesAt } from '@brawltome/replay-core'
import { heldButtonsAt } from './held-buttons'
import type { Room } from './video/close-up'
import { sidekickRoom, tightRoom, wideRoom } from './video/close-up'
import type { FightMoment } from './video/moments'

// a moment of the match that shows what an overlay draws: a close-up of the players, or the whole stage without any
export type Sample = { step: number; slots: number[]; room?: Room }

// a hit's shapes are tested up to this many steps before it lands
const longestSwing = 6
// by then the one hit is on their way
const flownSteps = 6
// by then they have left a trail
const trailedSteps = 14
// by then the sidekick has its player well in sight
const carriedSteps = 40

// as many buttons as a picture is wide enough for
const mostShown = 3

function hitboxStepOf(match: Match, { shownStep }: FightMoment): number | undefined {
  const runs = match.source.hitboxes ?? []

  const hasParts = (step: number) => runs.some(({ from, steps }) => (steps[Math.floor(step) - from]?.length ?? 0) > 0)

  return Array.from({ length: longestSwing }, (_, before) => shownStep - before).find(hasParts)
}

// the step before a hit at which the one who swings holds the most
function busiestSample(match: Match, hits: FightMoment[]): Sample | undefined {
  const samples = hits.flatMap(({ shownStep, slots }) =>
    Array.from({ length: longestSwing }, (_, before) => ({ step: shownStep - before, slots, room: tightRoom })),
  )

  const heldIn = ({ step, slots }: Sample) => {
    const { length } = heldButtonsAt(match, slots[0] ?? 0, step).labels

    return length <= mostShown ? length : 0
  }

  const [first, ...rest] = samples

  return first && rest.reduce((most, sample) => (heldIn(sample) > heldIn(most) ? sample : most), first)
}

function carriedSample(match: Match): Sample | undefined {
  for (const { slot, states } of match.timeline.sidekicks ?? []) {
    const carrying = states.find(([, state]) => state === 'carrying')

    if (carrying) {
      return { step: carrying[0] + carriedSteps, slots: [slot], room: sidekickRoom }
    }
  }

  return undefined
}

// sampleOf picks the moment an overlay's picture is of. most share the match's first hit, so a menu full of pictures
// asks for the art of a few moments only
export function sampleOf(match: Match, moments: FightMoment[], name: OverlayName | 'page'): Sample {
  const { startStep, endStep } = match.timeline
  const hits = moments.filter(({ slots }) => slots.length > 1)
  const hit = hits.find((moment) => launchesAt(match.timeline, moment.shownStep + 1).length > 0) ?? hits[0]
  const quiet: Sample = { step: Math.round((startStep + endStep) / 2), slots: match.slots.slice(0, 1) }
  const fight: Sample = hit ? { step: hit.shownStep + 1, slots: hit.slots, room: tightRoom } : quiet
  // whoever was hit comes last
  const victim: Sample = hit ? { step: hit.shownStep + flownSteps, slots: hit.slots.slice(-1), room: tightRoom } : quiet

  switch (name) {
    case 'hitboxes': {
      const swung = hits.find((moment) => hitboxStepOf(match, moment) !== undefined)

      return swung
        ? { step: hitboxStepOf(match, swung) ?? swung.shownStep, slots: swung.slots, room: tightRoom }
        : fight
    }

    case 'hurtboxes': {
      const tested = hits.find(({ shownStep }) => hurtboxesAt(match.timeline, shownStep).length > 0)

      return tested ? { step: tested.shownStep, slots: tested.slots, room: tightRoom } : victim
    }

    // where the hit that ended a stock landed, as its path is long by then
    case 'path': {
      const out = hits.find(({ isKnockout }) => isKnockout)

      return out ? { step: out.shownStep, slots: out.slots, room: wideRoom } : { step: endStep, slots: [] }
    }

    case 'inputs': {
      return busiestSample(match, hits) ?? quiet
    }

    case 'stage': {
      return { step: fight.step, slots: [] }
    }

    case 'trail': {
      return hit ? { step: hit.shownStep + trailedSteps, slots: hit.slots } : quiet
    }

    case 'stun': {
      return victim
    }

    case 'launches': {
      return { ...victim, room: undefined }
    }

    case 'page': {
      return { ...fight, room: undefined }
    }

    case 'sidekicks': {
      return carriedSample(match) ?? quiet
    }

    default: {
      return fight
    }
  }
}

export type SampleOf = (name: OverlayName | 'page') => Sample

// sampler picks each picture's moment once, for a menu that renders each frame of a match that plays
export function sampler(match: Match, moments: FightMoment[]): SampleOf {
  const known = new Map<OverlayName | 'page', Sample>()

  return (name) => {
    const sample = known.get(name) ?? sampleOf(match, moments, name)

    known.set(name, sample)

    return sample
  }
}
