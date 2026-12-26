import type { StoryMoment } from '../match-story'

// what a moment still has to come from where the replay stands
export type Rest = 'string' | 'ko' | null

// null too before its first hit, as the replay gets there by itself. a move that hits more than once is one hit here, so
// its last touch, which can come after its place in the string, is nothing to wait for
export function restOf(
  { startMs, endMs, hits, ko }: Pick<StoryMoment, 'startMs' | 'endMs' | 'hits' | 'ko'>,
  nowMs: number,
): Rest {
  const landed = hits.filter((hit) => startMs + hit.offsetMs <= nowMs).length

  if (landed === 0 || nowMs >= endMs) {
    return null
  }

  if (landed < hits.length) {
    return 'string'
  }

  return ko ? 'ko' : null
}
