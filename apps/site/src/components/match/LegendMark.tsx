import type { CSSProperties } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { slotColour } from './match-styles'

type LegendMarkProps = {
  player: { legendKey: string; skinId?: number | null; name: string }
  slot: number
  className?: string
  // true where the name stands right beside the picture
  isDecorative?: boolean
}

export function LegendMark({ player, slot, className = 'size-6 rounded-md', isDecorative = false }: LegendMarkProps) {
  const ring: CSSProperties = { '--tw-ring-color': slotColour(slot) }

  return (
    <img
      src={legendAvatarUrl(player.legendKey, player.skinId)}
      alt={isDecorative ? '' : player.name}
      title={isDecorative ? undefined : player.name}
      className={`shrink-0 bg-raised object-cover object-top ring-2 ${className}`}
      style={ring}
    />
  )
}
