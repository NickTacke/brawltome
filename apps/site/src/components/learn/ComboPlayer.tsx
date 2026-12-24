import type { GamePlayerProps } from '@brawltome/game-player'
import { GamePlayer } from '@brawltome/game-player'

// the player's own colours are neutral, these are the site's
const siteColours =
  '[--btg-accent:var(--color-primary)] [--btg-background:var(--color-ink)] [--btg-control:var(--color-raised)] [--btg-muted:var(--color-soft)] [--btg-text:var(--color-strong)]'

export function ComboPlayer(props: Omit<GamePlayerProps, 'className'>) {
  return <GamePlayer {...props} className={siteColours} />
}
