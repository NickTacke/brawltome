export const minRankingRetentionHours = 24
export const maxRankingRetentionHours = 365 * 24
export const maxRankingRetentionBatch = 200

export type RankingRetentionAuthorization = {
  operationId: string
  leaseOwner: string
  leaseToken: number
}

export type RankingRetentionInput = {
  retentionHours: number
  maxGenerations: number
}

// 'completed' means the batch was deleted and the operation marked succeeded in one transaction
export type RankingRetentionResult =
  | { outcome: 'completed'; deletedGenerations: number; expirableGenerations: number }
  | { outcome: 'lease-lost' }

export interface RankingRetentionStore {
  expireGenerations(
    authorization: RankingRetentionAuthorization,
    input: RankingRetentionInput,
  ): Promise<RankingRetentionResult>
}
