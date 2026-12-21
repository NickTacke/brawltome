import type { Database } from '@brawltome/foundation'

// the queue's notify_player_refresh_settled trigger publishes here whenever a player refresh reaches a terminal status
export const playerRefreshSettledChannel = 'refresh_operations_player_refresh_settled'

export type PlayerRefreshSettled = {
  operationId: string
  brawlhallaId: number
  status: 'succeeded' | 'dead_letter'
}

export function createPlayerRefreshSettledListener(database: Database) {
  return {
    // shares the client's single LISTEN connection. onListen runs on the first LISTEN and after every reconnect, when
    // notifications sent while the connection was down are lost
    listenPlayerRefreshSettled(onSettled: (event: PlayerRefreshSettled) => void, onListen?: () => void) {
      return database.sql.listen(
        playerRefreshSettledChannel,
        (payload) => {
          const event = parsePlayerRefreshSettled(payload)

          if (event) {
            onSettled(event)
          }
        },
        onListen,
      )
    },
  }
}

function parsePlayerRefreshSettled(payload: string): PlayerRefreshSettled | null {
  let value: unknown

  try {
    value = JSON.parse(payload)
  } catch {
    return null
  }

  if (!isRecord(value)) {
    return null
  }

  const { operationId, brawlhallaId, status } = value

  if (typeof operationId !== 'string' || operationId.length === 0 || operationId.length > 64) {
    return null
  }

  if (typeof brawlhallaId !== 'number' || !Number.isSafeInteger(brawlhallaId) || brawlhallaId < 1) {
    return null
  }

  if (status !== 'succeeded' && status !== 'dead_letter') {
    return null
  }

  return { operationId, brawlhallaId, status }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
