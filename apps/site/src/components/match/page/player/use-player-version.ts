import { useLocation } from '@tanstack/react-router'

// two ways to go through a player's match, to be chosen between on the live page: ?player=b is the second
export type PlayerVersion = 'a' | 'b'

export function usePlayerVersion(): PlayerVersion {
  const player = useLocation({ select: ({ search }) => search.player })

  return player === 'b' ? 'b' : 'a'
}
