import type { MatchInsights } from '@brawltome/contracts'
import { useCallback, useMemo, useState } from 'react'
import type { MatchPlayer } from './match-players'
import { matchPlayersOf } from './match-players'
import type { KnownPlayers } from './opening-player'
import { openingPlayerOf, ownPlayerOf } from './opening-player'

type Picked = {
  players: MatchPlayer[]
  picked: MatchPlayer | undefined
  // the visitor's own player, when they are in the match
  own: MatchPlayer | undefined
  pick: (slot: number) => void
  // the visitor has seen whose numbers the page shows, so that player stays
  settle: () => void
}

// the one player the whole page is about. it opens on who the visitor most likely wants and follows what is
// learned of them late, as their account is. once they have picked, or have seen a player with all known that
// will be, nothing changes it but a pick. the old page doesn't ask who is known and opens on the first
export function usePickedPlayer(insights: MatchInsights, known: KnownPlayers | null = null): Picked {
  const players = useMemo(() => matchPlayersOf(insights), [insights])
  const [keptSlot, setKeptSlot] = useState<number | null>(null)
  const opening = known ? openingPlayerOf(players, known) : players[0]
  const openingSlot = opening?.slot ?? null
  const picked = players.find((entry) => entry.slot === keptSlot) ?? opening
  const [isSeen, setIsSeen] = useState(false)
  const settle = useCallback(() => setIsSeen(true), [])

  // seen with all known that will be: the player on the page is kept from this render on
  if (isSeen && known?.isFinal && keptSlot === null && openingSlot !== null) {
    setKeptSlot(openingSlot)
  }

  return { players, picked, own: known ? ownPlayerOf(players, known) : undefined, pick: setKeptSlot, settle }
}
