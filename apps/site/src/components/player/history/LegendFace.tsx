import { legendAvatarUrl } from '../../guild/legend-avatar-url'
import type { RowPlayer } from '../../matches/list/match-row-model'

export function LegendFace({ player, className }: { player: RowPlayer; className: string }) {
  return (
    <img
      src={legendAvatarUrl(player.legendKey, player.skinId)}
      alt={player.legendName}
      loading="lazy"
      className={`shrink-0 rounded-md bg-raised object-cover object-top ${className}`}
    />
  )
}
