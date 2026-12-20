import type { PlayerHead } from './overlay-view'

// read from the results screen in the game's memory, the only source
export type PostMatchView = {
  isWin: boolean
  // one opponent in a 1v1, two in a 2v2
  opponents: PlayerHead[]
  tier: string | null
  tierChange: 'up' | 'down' | null
  // the 1v1 elo, or the team's elo in a 2v2
  rating: number
  ratingChange: number
  personal2v2: { rating: number; change: number } | null
  // null until the app uploads replays
  matchPage: MatchPageState | null
}

export type MatchPageState = 'uploading' | 'building' | 'ready'

// a minus sign, not a hyphen, so a loss lines up with a gain
export function signedChange(change: number): string {
  return change < 0 ? `−${Math.abs(change)}` : `+${change}`
}
