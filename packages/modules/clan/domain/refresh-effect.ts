import type { ClanRefreshSection } from './refresh-section'

export type ClanRefreshEffect = {
  operationId: string
  section: ClanRefreshSection
  leaseToken: number
  leaseExpiresAt: Date
}

export type ClanEffectPreparation = 'execute' | 'already-applied' | 'fenced'

// the stored effect row; isActive is worked out by the database clock, the same clock that expires the lease
export type RefreshEffectState = {
  leaseToken: number
  appliedAt: Date | null
  isActive: boolean
}

// a missing row, a newer lease, or a revoked or expired one fences the holder; a row already applied means the
// work is done
export function effectPreparation(state: RefreshEffectState | undefined, leaseToken: number): ClanEffectPreparation {
  if (!state || state.leaseToken !== leaseToken || !state.isActive) {
    return 'fenced'
  }

  if (state.appliedAt) {
    return 'already-applied'
  }

  return 'execute'
}
