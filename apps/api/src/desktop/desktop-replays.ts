import type { DesktopReplayContract } from '@brawltome/contracts'
import type { ReplaysDeps, UploadFile, UploadState } from '@brawltome/replays'
import { canSendAgain, readUpload, uploadReplays } from '@brawltome/replays'

type SentReplay = { accountId: string; file: UploadFile; lastModifiedMs: number | undefined }

export type DesktopReplays = {
  upload(sent: SentReplay): Promise<DesktopReplayContract>
  // null for an upload that isn't the account's
  read(accountId: string, uploadId: string): Promise<DesktopReplayContract | null>
}

type Standing = Pick<UploadState, 'status' | 'matchId' | 'rejection'> & { uploadId: string | null }

function toContract({ uploadId, status, matchId, rejection }: Standing): DesktopReplayContract {
  return { uploadId, status, matchId, rejection, canSendAgain: canSendAgain(rejection) }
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

      // the word a later read uses for it
      const status = outcome.status === 'queued' ? 'waiting' : outcome.status

      return toContract({ ...outcome, status })
    },

    async read(accountId, uploadId) {
      const upload = await readUpload(deps.database.sql, accountId, uploadId)

      return upload && toContract(upload)
    },
  }
}
