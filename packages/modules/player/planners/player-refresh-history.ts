import { interactivePlayerRefreshContract } from '../jobs/interactive-player-refresh-contract'

// the planners read back over finished player refreshes, and the retention planner deletes succeeded ones after the
// contract's window, so a longer read would quietly see fewer attempts than there were
export function requirePlayerRefreshHistory(planner: string, historyDays: number): void {
  const keptDays = interactivePlayerRefreshContract.keepSucceededDays

  if (keptDays !== undefined && historyDays > keptDays) {
    throw new Error(
      `${planner} reads ${historyDays} days of player refreshes, but succeeded ones are kept for ${keptDays}`,
    )
  }
}
