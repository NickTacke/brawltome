import type { DiscoveryPlayerHitContract } from '@brawltome/contracts'
import { Link } from '@tanstack/react-router'
import { keepFieldFocus } from './keep-field-focus'
import { PlayerHit } from './PlayerHit'
import { activeResultRowStyle, resultRowStyle } from './search-styles'

type PlayerResultProps = { player: DiscoveryPlayerHitContract; query: string; isActive: boolean; onOpen: () => void }

export function PlayerResult({ player, query, isActive, onOpen }: PlayerResultProps) {
  return (
    <Link
      to="/player/$id"
      params={{ id: String(player.brawlhallaId) }}
      onMouseDown={keepFieldFocus}
      onClick={onOpen}
      data-active={isActive}
      className={`${resultRowStyle} ${isActive ? activeResultRowStyle : ''}`}
    >
      <PlayerHit player={player} query={query} />
    </Link>
  )
}
