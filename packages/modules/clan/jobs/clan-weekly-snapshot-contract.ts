import type { JobContract } from '@brawltome/queue'
import { readPayloadObject } from '@brawltome/queue'

// stores every stored clan's guild points once a week; the week comes from the schedule window, so it has no payload
export type ClanWeeklySnapshotPayload = Record<string, never>

function parseClanWeeklySnapshotPayload(value: unknown): ClanWeeklySnapshotPayload {
  const payload = readPayloadObject(value, 'clan weekly snapshot')

  if (Object.keys(payload).length > 0) {
    throw new Error('clan weekly snapshot payload must be empty')
  }

  return {}
}

export const clanWeeklySnapshotContract: JobContract<ClanWeeklySnapshotPayload> = {
  kind: 'clan-weekly-snapshot',
  workClasses: ['maintenance'],
  parsePayload: parseClanWeeklySnapshotPayload,
  keepSucceededDays: 7,
  scheduled: true,
}
