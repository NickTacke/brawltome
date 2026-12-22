// what a portrait can't show by itself, read from the timeline: the hit a player is still reeling from
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { launchDirection, launchesAt } from '@brawltome/replay-core'

// the way a hit sent the player, as a unit vector in level units, and how far through its stun they are, 0 to 1
export type Hit = { x: number; y: number; progress: number }

export type FightSigns = { hitOf: (slot: number, step: number) => Hit | undefined }

export const noFightSigns: FightSigns = { hitOf: () => undefined }

export function fightSigns(timeline: ReplayTimelineInput): FightSigns {
  const launched = { launches: timeline.launches ?? undefined, stepMs: timeline.stepMs }

  return {
    hitOf: (slot, step) => {
      const stun = launchesAt(launched, step).find(({ launch }) => launch.victim === slot)

      return stun ? { ...launchDirection(stun.launch.angle), progress: stun.progress } : undefined
    },
  }
}
