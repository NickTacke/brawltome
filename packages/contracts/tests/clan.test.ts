import { describe, expect, test } from 'bun:test'
import type { ClanProfileContract } from '../src/clan'
import { clanProfileSchema, clanRefreshResponseSchema, playerClanMembershipSchema } from '../src/clan'

const profile = {
  clanId: 77,
  clanName: 'Exact',
  clanCreateDate: '2026-08-09T12:00:00.000Z',
  clanXp: '900719925474099312345',
  clanLifetimeXp: '1801439850948198711110',
  notice: null,
  tags: null,
  discordInviteCode: null,
  guildPoints: null,
  isRecruiting: null,
  profile: {
    checkedAt: null,
    checkProvenance: {
      source: 'legacy-import',
      outcome: 'legacy-unknown',
      legacyTimestamp: '2026-08-01T00:00:00.000Z',
    },
    lastSuccessAt: null,
    lastSuccessProvenance: null,
  },
  roster: null,
  members: [],
} satisfies ClanProfileContract

describe('canonical Clan contract', () => {
  test('preserves decimal XP and conservative legacy provenance', () => {
    expect(clanProfileSchema.parse(profile)).toEqual(profile)
  })

  test('represents unavailable member metadata as null', () => {
    const member = {
      brawlhallaId: 42,
      name: null,
      rank: null,
      joinDate: null,
      xp: '123',
      guildPoints: null,
    }

    expect(clanProfileSchema.parse({ ...profile, members: [member] }).members).toEqual([member])
  })

  test('allows a 41-digit derived lifetime while rejecting unsafe numeric XP', () => {
    expect(
      clanProfileSchema.parse({ ...profile, clanLifetimeXp: '19999999999999999999999999999999999999999' })
        .clanLifetimeXp,
    ).toHaveLength(41)

    expect(() => clanProfileSchema.parse({ ...profile, clanXp: Number.MAX_SAFE_INTEGER + 1 })).toThrow()

    expect(
      clanRefreshResponseSchema.parse({
        clan: profile,
        refresh: { outcome: 'rateLimited', retry: { kind: 'after', afterSeconds: 15 } },
      }).clan,
    ).toEqual(profile)
  })

  test('publishes a narrow Clans-owned membership', () => {
    expect(playerClanMembershipSchema.parse({ clanId: 77, clanName: 'Exact' })).toEqual({
      clanId: 77,
      clanName: 'Exact',
    })
  })

  test('takes the tier and weekly rank of the clan with a membership', () => {
    const membership = { clanId: 77, clanName: 'Exact', tier: 5, weekRank: 4 }

    expect(playerClanMembershipSchema.parse(membership)).toEqual(membership)
    expect(playerClanMembershipSchema.parse({ ...membership, weekRank: null }).weekRank).toBeNull()
    expect(() => playerClanMembershipSchema.parse({ ...membership, tier: 6 })).toThrow()
    expect(() => playerClanMembershipSchema.parse({ ...membership, weekRank: 0 })).toThrow()
  })
})
