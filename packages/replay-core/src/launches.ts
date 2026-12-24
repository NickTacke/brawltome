// the replay api's launches (ReplayLaunch): which are in their stun at a step, and the way each sends the player. no
// Node APIs
import { stepMsOf } from './clock.ts'
import type { ReplayLaunch } from './replay-timeline.ts'
import type { Timeline } from './timeline.ts'

// progress runs from 0 at the hit to 1 when the stun ends
export type LaunchInStun = { launch: ReplayLaunch; progress: number }

// the victim's last launch up to a step: a new hit starts the stun over
function lastLaunchByVictim(launches: ReplayLaunch[], step: number): ReplayLaunch[] {
  const last = new Map<number, ReplayLaunch>()

  for (const launch of launches) {
    // in step order, so none after this one has happened yet
    if (launch.step > step) {
      break
    }

    last.set(launch.victim, launch)
  }

  return [...last.values()]
}

// launchesAt lists, for each player still in the stun of their last launch at a step, that launch and how far through
// the stun they are
export function launchesAt(timeline: Pick<Timeline, 'launches' | 'stepMs'>, step: number): LaunchInStun[] {
  const stepMs = stepMsOf(timeline)
  const found: LaunchInStun[] = []

  for (const launch of lastLaunchByVictim(timeline.launches ?? [], step)) {
    const stunSteps = launch.stunMs / stepMs
    const since = step - launch.step

    if (since > stunSteps) {
      continue
    }

    found.push({ launch, progress: stunSteps === 0 ? 1 : since / stunSteps })
  }

  return found
}

// lastLaunchBefore is the last launch that sent a player flying before a step
export function lastLaunchBefore(
  timeline: Pick<Timeline, 'launches'>,
  slot: string | number,
  step: number,
): ReplayLaunch | undefined {
  return timeline.launches?.filter((launch) => launch.step < step && String(launch.victim) === String(slot)).at(-1)
}

// launchDirection is the unit vector an angle sends a player along, in level units: the angle counts up from the
// right, against the level's y, which points down
export function launchDirection(angle: number): { x: number; y: number } {
  const radians = (angle * Math.PI) / 180

  return { x: Math.cos(radians), y: -Math.sin(radians) }
}
