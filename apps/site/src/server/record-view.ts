import '@tanstack/react-start/server-only'
import { playerViewResponseSchema } from '@brawltome/contracts'
import { writeApi } from './api'
import { optionalRead } from './optional-read'
import { logFailure } from './telemetry'
import type { Visitor } from './visitor-headers'

// the api counts views as refresh demand; best effort, never throws
export async function recordView(playerId: number, visitor: Visitor): Promise<void> {
  const description = `count a view of player ${playerId}`

  try {
    await writeApi('POST', `/players/${playerId}/views`, {}, playerViewResponseSchema, description, {
      ...optionalRead,
      headers: visitor.headers,
    })
  } catch (error) {
    logFailure('site.player_views.send_failed', error)
  }
}
