import { describe, expect, test } from 'bun:test'
import { proofEffectState } from '../../db/proof-effects'
import type { AccountsJobDependencies } from '../../jobs/accounts-jobs'
import { createAccountsJobs } from '../../jobs/accounts-jobs'

const idleDependencies: AccountsJobDependencies = {
  accounts: { resolvePrimaryPlayerVerification: async () => ({}) as never },
  createEvidenceResolver: () => ({ resolve: async () => null }),
  proofEffects: { commit: async () => 'applied' },
}

describe('createAccountsJobs', () => {
  test('the verification job reads the proof effect table on an expired lease', () => {
    const [verification] = createAccountsJobs(idleDependencies)

    expect(verification.effectState).toBe(proofEffectState)
  })
})
