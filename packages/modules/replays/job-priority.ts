import type { TransactionSql } from '@brawltome/foundation'

// whether the work was asked for by somebody everyone else goes before, such as a public replay api key
export type Priority = { isLowPriority: boolean }

// a waiting parse moves up once somebody who isn't low priority wants the same file. only a pending job is touched:
// a finishing job holds its own row and then waits for the file's, which the caller holds
export async function raiseWaitingJob(transaction: TransactionSql, digest: string): Promise<void> {
  await transaction`
    UPDATE replays.jobs SET is_low_priority = false
    WHERE digest = ${digest} AND status = 'pending' AND is_low_priority
  `
}
