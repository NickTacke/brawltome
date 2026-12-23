import type { LeaderboardEntry } from '@brawltome/contracts'

type GamesBarProps = { entry: Pick<LeaderboardEntry, 'games' | 'wins' | 'losses'>; fullBarGames: number }

// a bar that is cut off at the full width ends square
export function GamesBar({ entry, fullBarGames }: GamesBarProps) {
  if (entry.games === 0 || fullBarGames === 0) {
    return null
  }

  const share = Math.min(entry.games / fullBarGames, 1)
  const endStyle = entry.games <= fullBarGames ? 'rounded-r-full' : ''

  return (
    <span className="flex h-2.5 min-w-3 gap-0.5" style={{ width: `${share * 100}%` }}>
      <span
        className={`min-w-0.5 rounded-l-full bg-record-win/70 ${entry.losses === 0 ? endStyle : ''}`}
        style={{ flex: entry.wins }}
      />
      {entry.losses > 0 && (
        <span className={`min-w-0.5 bg-record-loss/45 ${endStyle}`} style={{ flex: entry.losses }} />
      )}
    </span>
  )
}
