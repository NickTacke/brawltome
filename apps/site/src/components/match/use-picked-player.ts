import type { MatchInsights } from '@brawltome/contracts'
import { useMemo, useState } from 'react'
import type { MatchPlayer } from './match-players'
import { matchPlayersOf } from './match-players'

type Picked = { players: MatchPlayer[]; picked: MatchPlayer | undefined; pick: (slot: number) => void }

export function usePickedPlayer(insights: MatchInsights, opensOn: 'first' | 'loser' = 'first'): Picked {
  const players = useMemo(() => matchPlayersOf(insights), [insights])
  const [pickedSlot, setPickedSlot] = useState<number | null>(null)
  const loser = opensOn === 'loser' ? players.find(({ player }) => !player.isWinner) : undefined
  const opening = loser ?? players[0]
  const picked = players.find((entry) => entry.slot === pickedSlot) ?? opening

  return { players, picked, pick: setPickedSlot }
}
