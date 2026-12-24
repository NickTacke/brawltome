export type MovedPath = { from: string; to: string }

// addresses under /v1 that moved, with everything below them. the old one keeps answering
export const movedPaths: readonly MovedPath[] = [
  // sites with a key and older versions of the npm client still call these
  { from: '/replay-api/parses', to: '/replays' },
]

function isAtOrBelow(path: string, parent: string): boolean {
  return path === parent || path.startsWith(`${parent}/`)
}

// answered in place rather than redirected, since curl and some HTTP clients don't follow a redirected upload
export function followMovedPath(request: Request, prefix: string, moves: readonly MovedPath[] = movedPaths): Request {
  const url = new URL(request.url)
  const move = moves.find(({ from }) => isAtOrBelow(url.pathname, prefix + from))

  if (!move) {
    return request
  }

  url.pathname = prefix + move.to + url.pathname.slice(prefix.length + move.from.length)

  return new Request(url, request)
}
