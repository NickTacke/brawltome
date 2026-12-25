import type { GamePlayerProps } from '@brawltome/game-player'
import { GamePlayer } from '@brawltome/game-player'

// the player's own colours and corners are neutral, these are the site's
const siteStyle =
  '[--btg-accent:var(--color-primary)] [--btg-background:var(--color-ink)] [--btg-control:var(--color-raised)] [--btg-muted:var(--color-soft)] [--btg-radius:var(--radius-control)] [--btg-text:var(--color-strong)]'

// its text is in px, and the site's grows with the window
const siteText = { fontSize: 'var(--text-body)', lineHeight: 'var(--text-body--line-height)' }

export function ComboPlayer({ className = '', ...props }: Omit<GamePlayerProps, 'style' | 'onError'>) {
  // counted with the other errors of the tab, as a game that crashes starts over and shows nothing of it
  return (
    <GamePlayer
      {...props}
      isPreloaded
      className={`${siteStyle} ${className}`}
      style={siteText}
      onError={(error) => reportError(error)}
    />
  )
}
