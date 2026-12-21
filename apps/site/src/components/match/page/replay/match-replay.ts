import type { ReplayTimelineInput, Timeline } from '@brawltome/replay-core'

// the match's replay once it has arrived: what every picture on the page is read from
export type MatchReplay = {
  source: ReplayTimelineInput
  timeline: Timeline
}

export function readMatchReplay(source: ReplayTimelineInput | null, timeline: Timeline | null): MatchReplay | null {
  return source && timeline ? { source, timeline } : null
}
