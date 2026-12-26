// what a page passes brawltomeArt, and what it hears back while the art loads

// bytes of the match's art loaded so far, how much of what its first seconds draw is there (0 to 1), and whether they
// can be drawn
export type ArtProgress = { loaded: number; total: number; startShare: number; started: boolean }

export type ArtFetch = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>

export type BrawltomeArtOptions = {
  // the match's manifest, as GET /v1/replays/{id}/art gives it
  manifestUrl: string
  // the art store's root, which every path inside the manifest resolves against
  baseUrl: string
  // for a page that fetches the art through its own proxy, or with headers of its own
  fetch?: ArtFetch
  onProgress?: (progress: ArtProgress) => void
  // art that fails after the match has started playing, which the viewer's own onError never sees
  onError?: (error: Error) => void
  // loads a sprite sheet when it's first drawn from, or loadAnimations asks for it, rather than all of them
  isOnDemand?: boolean
}

// animations to have ready, by the manifest's numbers: a player's by slot, or the objects' where slot is left out
export type WantedAnimations = { slot?: string; indexes: Iterable<number> }
