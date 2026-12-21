export type CanonicalRankedEffect = {
  operationId: string
  effectOperationId?: string
  leaseOwner: string
  leaseToken: number
  effectCreatedAt: string
  section: 'ranked'
}

export type FencedResult = 'applied' | 'already-applied' | 'lease-lost'
export type CanonicalWriteResult = FencedResult | 'stale'
