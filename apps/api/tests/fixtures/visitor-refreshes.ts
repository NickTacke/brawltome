import type { ActorAdmissionResult, AdmissionActor } from '@brawltome/request-admission'

export const now = Date.parse('2026-11-09T12:00:00.000Z')
export const freshAt = new Date(now - 60_000)
const staleAt = new Date(now - 2 * 24 * 60 * 60 * 1_000)

export type RefreshFakeOptions = { lastSuccessAt?: Date; actor?: ActorAdmissionResult }

function section(lastSuccessAt: Date) {
  return { checkedAt: lastSuccessAt, lastSuccessAt, checkProvenance: { source: 'v1-guild-stats', outcome: 'success' } }
}

function storedClan(lastSuccessAt: Date) {
  return {
    clanId: 77,
    clanName: 'Valhalla',
    clanCreateDate: new Date('2026-01-01T00:00:00.000Z'),
    clanXp: '10',
    clanLifetimeXp: '10',
    notice: null,
    tags: null,
    discordInviteCode: null,
    guildPoints: null,
    isRecruiting: null,
    profile: section(lastSuccessAt),
    roster: section(lastSuccessAt),
    members: [],
  }
}

function createReservations(reserved: unknown[]) {
  const reservation = { outcome: 'reserved', operationId: crypto.randomUUID(), reservationToken: crypto.randomUUID() }

  const reserve = async (input: unknown) => {
    reserved.push(input)

    return reservation
  }

  return {
    takeOverPlayerRefresh: async () => ({ outcome: 'none' as const }),
    findActiveInteractivePlayerRefresh: async () => null,
    reserveInteractivePlayerRefresh: reserve,
    activateInteractivePlayerRefresh: async () => 'transitioned',
    rejectInteractivePlayerRefresh: async () => 'transitioned',
    findActiveClanRefresh: async () => null,
    reserveClanRefresh: reserve,
    activateClanRefresh: async () => 'transitioned',
    rejectClanRefresh: async () => 'transitioned',
  }
}

// player 7 and guild 77, stale unless told otherwise, with who was charged for a refresh and what was reserved
export function createRefreshFakes({ lastSuccessAt = staleAt, actor }: RefreshFakeOptions = {}) {
  const admitted: AdmissionActor[] = []
  const reserved: unknown[] = []
  const reservations = createReservations(reserved)

  const dependencies = {
    playerReferenceQueries: { byId: async () => ({ brawlhallaId: 7, name: 'Seven', aliases: [] }) },
    rankedPlayerQueries: { byId: async () => ({ lastSuccessAt }) },
    careerPlayerQueries: { byId: async () => ({ lastSuccessAt, snapshotSource: 'v0-player-snapshot' }) },
    playerRefreshReservations: reservations,
    clanRepo: { getById: async () => storedClan(lastSuccessAt) },
    clanRefreshReservations: reservations,
    requestAdmission: {
      admitActor: async (admittedActor: AdmissionActor) => {
        admitted.push(admittedActor)

        return actor ?? { outcome: 'admitted' }
      },
      hasActorReservation: async () => false,
    },
    now: () => now,
  }

  return { dependencies, admitted, reserved }
}
