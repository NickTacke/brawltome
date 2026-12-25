import { describe, expect, test } from 'bun:test'
import { runJobOnce } from '@brawltome/queue/testing'
import { createClanDiscoveryProjectionJob } from '../../jobs/clan-discovery-projection-job'
import { createQueueSpy, discoveryLease } from './job-fixtures'

function clanLease() {
  return discoveryLease({ kind: 'clan-discovery-projection', payload: { batchSize: 100 } })
}

describe('clan discovery projection job', () => {
  test('fails with clan_discovery_projection_failed when nothing landed', async () => {
    const { queue, failures } = createQueueSpy([clanLease()])

    const job = createClanDiscoveryProjectionJob({
      deliverPending: async () => {
        throw new Error('delivery failed')
      },
      projectionEffectState: async () => 'none',
      leaseActive: async () => true,
    })

    await runJobOnce(queue, job)

    expect(failures.map(({ code }) => code)).toEqual(['clan_discovery_projection_failed'])
  })

  test('retries an applied effect and takes the discovery claim lock', async () => {
    const { queue, appliedRetries } = createQueueSpy([clanLease()])

    const job = createClanDiscoveryProjectionJob({
      deliverPending: async () => {
        throw new Error('owner acknowledgment failed')
      },
      projectionEffectState: async () => 'applied',
      leaseActive: async () => true,
    })

    expect(await runJobOnce(queue, job)).toBe('retry')

    expect(appliedRetries()).toBe(1)
    expect(job.claimLockKey?.('effect')).toBe('discovery-effect:effect')
  })
})
