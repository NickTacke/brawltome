import type { MatchDetailContract } from '@brawltome/contracts'

type Replay = Pick<MatchDetailContract, 'timelinePath' | 'mapPictureUrl' | 'art' | 'insights'>

type Preload = { rel: 'preload'; href: string } & (
  | { as: 'fetch'; crossOrigin: 'anonymous' }
  | { as: 'image'; fetchPriority: 'high' }
)

const file = (href: string | null): Preload[] =>
  href ? [{ rel: 'preload', href, as: 'fetch', crossOrigin: 'anonymous' }] : []

// what the replay opens with, asked for while the page's scripts are still on their way
export function replayPreloads({ timelinePath, mapPictureUrl, art, insights }: Replay): Preload[] {
  // a match without insights gets the page without a replay
  if (!insights) {
    return []
  }

  const picture: Preload[] = mapPictureUrl
    ? [{ rel: 'preload', href: mapPictureUrl, as: 'image', fetchPriority: 'high' }]
    : []

  // art without a timeline has nothing to play it
  return [...picture, ...file(timelinePath), ...file(timelinePath ? art.manifestUrl : null)]
}
