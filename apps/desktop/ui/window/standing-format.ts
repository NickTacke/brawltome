import { isInPlacement, knownTier, PLACEMENT_GAMES, tierLabel } from '../overlay/card-format'
import type { AppStatus, OwnResult, OwnStanding } from './app-status'

export type TodayResults = { wins: number; losses: number; ratingChange: number }
type WaitingText = { title: string; hint: string }

// memory gives only elo and games, so this is the base tier, as on the overlay cards
export function ownTier(you: OwnStanding): string | null {
  return knownTier(you)
}

// 'Diamond', or 'Placement 3/10' while the game still places the player
export function ownRankText(you: OwnStanding): string {
  if (isInPlacement(you)) {
    return `Placement ${you.games}/${PLACEMENT_GAMES}`
  }

  return tierLabel(ownTier(you) ?? 'none')
}

// the ranked 1v1 results since local midnight; null when there are none
export function todayResults(results: OwnResult[], nowMs: number): TodayResults | null {
  const today = new Date(nowMs).toDateString()
  const todays = results.filter((result) => new Date(result.atMs).toDateString() === today)

  if (todays.length === 0) {
    return null
  }

  const wins = todays.filter((result) => result.isWin).length
  const ratingChange = todays.reduce((sum, result) => sum + result.ratingChange, 0)

  return { wins, losses: todays.length - wins, ratingChange }
}

// what the window says until it knows the player's standing
export function waitingText({ game, detection }: Pick<AppStatus, 'game' | 'detection'>): WaitingText {
  if (game.state !== 'running') {
    return { title: 'Waiting for Brawlhalla', hint: 'Start the game' }
  }

  if (detection.state === 'ready') {
    return { title: 'Queue a ranked 1v1', hint: 'Your Elo shows when it loads' }
  }

  return { title: 'Waiting for Brawlhalla', hint: '' }
}
