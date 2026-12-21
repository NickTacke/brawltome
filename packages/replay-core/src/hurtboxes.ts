// the replay api's hurtboxes (ReplayHurtbox) read into a capsule per step, and the capsules at a step. no Node APIs
import type { ReplayHurtbox } from './replay-timeline.ts'
import type { Timeline } from './timeline.ts'

// every point within radius of the line between the two ends, in level units, y down
export type Capsule = { fromX: number; fromY: number; toX: number; toY: number; radius: number }

// a player's capsule at each step from `from`, null for a step the game didn't test them at
export type HurtboxTrack = { from: number; capsules: Array<Capsule | null> }

export type Hurtbox = Capsule & { slot: number }

// the api's lists count tenths of a level unit
const perUnit = 10

// each number is the change since the last step that had one, the first from 0
function runningSums(changes: Array<number | null>): Array<number | null> {
  let sum = 0

  return changes.map((change) => {
    if (change === null) {
      return null
    }

    sum += change

    return sum
  })
}

function trackOf(hurtbox: ReplayHurtbox): HurtboxTrack {
  const x = runningSums(hurtbox.x)
  const y = runningSums(hurtbox.y)
  const lineX = runningSums(hurtbox.lineX)
  const lineY = runningSums(hurtbox.lineY)
  const radius = runningSums(hurtbox.radius)

  const capsules = x.map((endX, index): Capsule | null => {
    const endY = y[index] ?? null
    const acrossX = lineX[index] ?? null
    const acrossY = lineY[index] ?? null
    const reach = radius[index] ?? null

    if (endX === null || endY === null || acrossX === null || acrossY === null || reach === null) {
      return null
    }

    return {
      fromX: endX / perUnit,
      fromY: endY / perUnit,
      toX: (endX + acrossX) / perUnit,
      toY: (endY + acrossY) / perUnit,
      radius: reach / perUnit,
    }
  })

  return { from: hurtbox.from, capsules }
}

// hurtboxTracksOf reads the api's hurtboxes into a capsule per step, keyed by slot
export function hurtboxTracksOf(hurtboxes: ReplayHurtbox[]): Record<string, HurtboxTrack> {
  const tracks: Record<string, HurtboxTrack> = {}

  for (const hurtbox of hurtboxes) {
    tracks[String(hurtbox.slot)] = trackOf(hurtbox)
  }

  return tracks
}

// hurtboxesAt lists the capsule of each player the game tested at a step
export function hurtboxesAt(timeline: Pick<Timeline, 'hurtboxes'>, step: number): Hurtbox[] {
  const whole = Math.floor(step)
  const found: Hurtbox[] = []

  for (const [slot, track] of Object.entries(timeline.hurtboxes ?? {})) {
    const capsule = track.capsules[whole - track.from]

    if (capsule) {
      found.push({ slot: Number(slot), ...capsule })
    }
  }

  return found
}
