import { parseEntityId } from '../../lib'

export type SearchTarget = { kind: 'player' | 'guild'; id: number }

const shortestQueryLength = 2

// people paste the label along with their id, like "User ID: 123"
const idLabel = /^(?:(?:user|player|brawlhalla)\s+)?id(?:\s*:\s*|\s+)/i

export function typedPlayerId(query: string): number | null {
  return parseEntityId(query.trim().replace(idLabel, ''))
}

// null while it is too short to match anything useful
export function searchTerm(query: string): string | null {
  const term = String(typedPlayerId(query) ?? query.trim())

  return term.length >= shortestQueryLength ? term : null
}

// the highlighted result, else the player whose Brawlhalla id was typed
export function enterTarget(query: string, highlighted: SearchTarget | undefined): SearchTarget | null {
  if (highlighted) {
    return highlighted
  }

  const playerId = typedPlayerId(query)

  if (playerId === null) {
    return null
  }

  return { kind: 'player', id: playerId }
}

// wraps past either end; -1 means nothing is highlighted
export function movedIndex(currentIndex: number, step: 1 | -1, resultCount: number): number {
  if (resultCount === 0) {
    return -1
  }

  // from nothing highlighted, up should land on the last result rather than the one before it
  const startIndex = currentIndex === -1 && step === -1 ? 0 : currentIndex

  return (startIndex + step + resultCount) % resultCount
}
