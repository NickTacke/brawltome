import type { DesktopReplayContract } from '@brawltome/contracts'
import type { ReplaysDeps, UploadFile } from '@brawltome/replays'
import { readUpload, uploadReplays } from '@brawltome/replays'

type SentReplay = { accountId: string; file: UploadFile; lastModifiedMs: number | undefined }

export type DesktopReplays = {
  upload(sent: SentReplay): Promise<DesktopReplayContract>
  // null for an upload that isn't the account's
  read(accountId: string, uploadId: string): Promise<DesktopReplayContract | null>
}

export function createDesktopReplays(deps: ReplaysDeps, operatorAccountIds: readonly string[]): DesktopReplays {
  return {
    async upload({ accountId, file, lastModifiedMs }) {
      const [outcome] = await uploadReplays(deps, {
        accountId,
        isOperator: operatorAccountIds.includes(accountId),
        files: [file],
        lastModifiedMs: lastModifiedMs === undefined ? undefined : [lastModifiedMs],
        byApp: true,
      })

      if (!outcome) {
        throw new Error(`upload a replay from the app for account ${accountId}: it has no outcome`)
      }

      const { uploadId, matchId, rejection } = outcome
      // the word a later read uses for it
      const status = outcome.status === 'queued' ? 'waiting' : outcome.status

      return { uploadId, status, matchId, rejection }
    },

    read: (accountId, uploadId) => readUpload(deps.database.sql, accountId, uploadId),
  }
}
