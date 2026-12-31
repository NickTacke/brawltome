import { describe, expect, test } from 'bun:test'
import type { GuildDetailContract } from '@brawltome/contracts'
import { GuildOverview } from '../src/components/guild/GuildOverview'
import { rankedRecord } from '../src/components/guild/ranked-statistics'
import type { MemberSummary } from '../src/components/guild/roster'
import { rankMembers } from '../src/components/guild/roster'
import { guildDetail, guildMember } from './guild-fixtures'
import { renderWithRoutes } from './render-in-router'

const loadedAt = '2026-12-26T12:00:00.000Z'
const places = { thisWeek: 2, allTime: 3, xp: 9, averageElo: 1234 }

function summary(brawlhallaId: number, rating: number, overrides: Partial<MemberSummary> = {}): MemberSummary {
  return {
    brawlhallaId,
    rating,
    wins: 30,
    games: 50,
    seenAt: loadedAt,
    mainLegend: null,
    lastSkinId: null,
    ...overrides,
  }
}

function textOf(guild: GuildDetailContract, summaries: MemberSummary[] = []): string {
  const html = renderWithRoutes(
    <GuildOverview
      guild={guild}
      members={rankMembers(guild.members, summaries)}
      record={rankedRecord(summaries, new Date(loadedAt))}
      hasAllSummaries
    />,
  )

  return html.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ')
}

describe('guild ranking', () => {
  test("shows the guild's place by average elo with the number of the rankings", () => {
    expect(textOf(guildDetail({ places }))).toContain('#1,234 Average Elo 1,654')
  })

  test('shows the average without a place while too few members are rated', () => {
    expect(textOf(guildDetail())).toContain('— Average Elo 1,654')
  })

  test('leaves the row out for a guild without rated members', () => {
    const guild = guildDetail()

    expect(textOf({ ...guild, oneVsOne: { ...guild.oneVsOne, averageRating: null } })).not.toContain('Average Elo')
  })

  test('shows one average only, also when the profiles of the members give another', () => {
    const members = Array.from({ length: 6 }, (_, index) => guildMember(index + 1))
    const summaries = members.map(({ brawlhallaId }) => summary(brawlhallaId, 1700))
    const text = textOf(guildDetail({ places, members }), summaries)

    expect(text).toContain('300 games · 60.0% win rate')
    expect(text.toLowerCase().match(/average elo/g)).toHaveLength(1)
  })

  test('says nothing about games when no rated member was seen recently', () => {
    const members = [guildMember(1)]
    const text = textOf(guildDetail({ members }), [summary(1, 1700, { seenAt: '2026-10-01T12:00:00.000Z' })])

    expect(text).toContain('Ranked statistics')
    expect(text).not.toContain('0 games')
  })

  test('writes a single game in the singular', () => {
    const members = [guildMember(1)]

    expect(textOf(guildDetail({ members }), [summary(1, 1700, { wins: 1, games: 1 })])).toContain(
      'Ranked statistics 1 game 1,700',
    )
  })
})
