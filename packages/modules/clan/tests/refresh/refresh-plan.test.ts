import { describe, expect, test } from 'bun:test'
import { planClanRefresh } from '../../refresh/refresh-plan'

const now = Date.parse('2026-12-21T12:00:00.000Z')
const hourMs = 60 * 60 * 1000

function hoursAgo(hours: number): Date {
  return new Date(now - hours * hourMs)
}

function storedClan(profileAt: Date | null, rosterAt: Date | null) {
  return { profile: { lastSuccessAt: profileAt }, roster: { lastSuccessAt: rosterAt } }
}

describe('planClanRefresh', () => {
  test('plans nothing while both sections are at most an hour old', () => {
    expect(planClanRefresh(9, storedClan(hoursAgo(0.5), hoursAgo(1)), now)).toBeNull()
  })

  test('refreshes a section a millisecond past the hour, keyed on the stored times', () => {
    const profileAt = hoursAgo(0.5)
    const rosterAt = hoursAgo(1)

    expect(planClanRefresh(9, storedClan(profileAt, rosterAt), now + 1)).toEqual({
      staleSections: ['roster'],
      dedupeKey: `clan:9:profile:${profileAt.getTime()}:roster:${rosterAt.getTime()}:sections:roster`,
    })
  })

  test('refreshes both sections of a clan never stored, with zero times in the key', () => {
    expect(planClanRefresh(9, null, now)).toEqual({
      staleSections: ['profile', 'roster'],
      dedupeKey: 'clan:9:profile:0:roster:0:sections:profile,roster',
    })
  })

  test('refreshes a roster never checked', () => {
    const profileAt = hoursAgo(0.5)

    expect(planClanRefresh(9, { profile: { lastSuccessAt: profileAt }, roster: null }, now)).toEqual({
      staleSections: ['roster'],
      dedupeKey: `clan:9:profile:${profileAt.getTime()}:roster:0:sections:roster`,
    })
  })
})
