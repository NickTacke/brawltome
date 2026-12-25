import type { MatchDetailContract } from '@brawltome/contracts'

// art is only waited for where there is a timeline to draw, so without one the replay file is being read again
export function isBeingRead({ timelinePath, art }: Pick<MatchDetailContract, 'timelinePath' | 'art'>): boolean {
  return timelinePath === null && art.state === 'queued'
}
