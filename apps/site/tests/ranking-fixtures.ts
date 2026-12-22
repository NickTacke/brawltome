import type { ClanBoardContract } from '@brawltome/contracts'

const observedAt = '2026-11-09T12:00:00.000Z'

function leaderboardEntry(standing: number) {
  return {
    standing,
    sourceRank: standing,
    region: 'EU',
    rating: 2500 - standing,
    peakRating: 2600,
    wins: 60,
    losses: 40,
    games: 100,
    tier: 'Diamond',
    identity: { type: 'one-vs-one-player', player: { brawlhallaId: standing, name: `Player${standing}` } },
  }
}

type PageShape = { page: number; entryCount: number; totalRows: number }

// ranks count on from the page's first row
export function leaderboardBody({ page, entryCount, totalRows }: PageShape) {
  const firstStanding = (page - 1) * 30 + 1

  return {
    status: 'fresh',
    mode: '1v1',
    snapshotId: '00000000-0000-4000-8000-000000000001',
    generationId: '00000000-0000-4000-8000-000000000002',
    region: 'EU',
    observedAt,
    publishedAt: observedAt,
    expectedNextPublicationAt: observedAt,
    provenance: { source: 'brawlhalla-v1-ranked-leaderboard', contractVersion: 2, pageDepth: 1 },
    page,
    pageSize: 30,
    hasMore: page * 30 < totalRows,
    totalRows,
    entries: Array.from({ length: entryCount }, (_, index) => leaderboardEntry(firstStanding + index)),
  }
}

function guild(place: number) {
  return {
    place,
    clanId: place * 10,
    clanName: `Guild${place}`,
    tier: 5,
    memberCount: 150,
    memberLimit: 200,
    weekRank: place,
    previousWeekRank: place + 3,
    lastWeekPoints: String(100_000 - place),
    guildPoints: '34500000',
    lifetimeXp: '123400000',
    averageRating: 1654,
    ranks: { valhallan: 1, diamond: 4, platinum: 10, gold: 20, silverOrLower: 5 },
    topPlayer: { brawlhallaId: place, name: `Player${place}`, rating: 2400, legend: 'bodvar' },
  }
}

// places count on from the page's first row
export function guildBoardBody({ page, entryCount, totalRows }: PageShape): ClanBoardContract {
  const firstPlace = (page - 1) * 30 + 1

  return {
    page,
    pageSize: 30,
    totalRows,
    mostRatedMembers: 80,
    entries: Array.from({ length: entryCount }, (_, index) => guild(firstPlace + index)),
  }
}
