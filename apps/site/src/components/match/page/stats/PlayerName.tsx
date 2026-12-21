import type { SummaryPlayer } from '@brawltome/contracts'
import { LegendMark } from '../../LegendMark'

// whose row this is, the same in every section
export function PlayerName({ player, isLarge = false }: { player: SummaryPlayer; isLarge?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <LegendMark
        player={player}
        slot={player.slot}
        className={isLarge ? 'size-10 rounded-md max-lg:size-8' : 'size-7 rounded-md'}
        isDecorative
      />
      <span className="truncate font-bold text-strong">{player.name}</span>
    </span>
  )
}
