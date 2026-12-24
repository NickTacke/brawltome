import { describe, expect, test } from 'bun:test'
import { mapPlayer } from '../api/map-player'
import type { PlayerBoardPlaces } from '../api/runtime'
import type { SeasonStanding } from '../domain/player-standing'

const currentSeason = 42
const partner = { brawlhallaId: 8, name: 'Partner' }

const valhallanEverywhere: PlayerBoardPlaces = {
  globalRank: 3,
  regionRank: 1,
  valhallan: {
    oneVsOne: true,
    fixedTwoVsTwoTeams: [{ brawlhallaIdOne: 7, brawlhallaIdTwo: partner.brawlhallaId }],
    soloTwoVsTwo: true,
  },
}

function standingOf(season: number): SeasonStanding {
  return {
    season,
    region: 'EU',
    rating: 2500,
    peakRating: 2600,
    tier: 'Diamond',
    wins: 60,
    games: 100,
    seenAt: new Date('2026-12-23T20:00:00Z'),
  }
}

function tiersIn(season: number, places: PlayerBoardPlaces) {
  const standing = standingOf(season)

  const player = {
    brawlhallaId: 7,
    name: 'Player',
    otherNames: [],
    mainLegendId: null,
    oneVsOne: standing,
    twoVsTwo: [{ ...standing, partner }],
    soloTwoVsTwo: standing,
  }

  const { oneVsOne, twoVsTwo, soloTwoVsTwo } = mapPlayer(player, currentSeason, places).ranked

  return [oneVsOne?.tier, twoVsTwo[0]?.tier, soloTwoVsTwo?.tier]
}

function mainLegendOf(mainLegendId: number | null) {
  const nobody = { brawlhallaId: 7, name: null, otherNames: [], oneVsOne: null, twoVsTwo: [], soloTwoVsTwo: null }

  return mapPlayer({ ...nobody, mainLegendId }, currentSeason, valhallanEverywhere).mainLegend
}

describe('mapPlayer', () => {
  test('names the main legend, and has none for a legend our game data lacks', () => {
    expect(mainLegendOf(3)).toEqual({ id: 3, name: 'Bödvar' })
    expect(mainLegendOf(9_999)).toBeNull()
    expect(mainLegendOf(null)).toBeNull()
  })

  test('has Valhallan from the boards in every mode', () => {
    expect(tiersIn(currentSeason, valhallanEverywhere)).toEqual(['Valhallan', 'Valhallan', 'Valhallan'])
  })

  test('has no Valhallan of this season on a standing from last season', () => {
    expect(tiersIn(currentSeason - 1, valhallanEverywhere)).toEqual(['Diamond', 'Diamond', 'Diamond'])
  })

  test('keeps the tier we saw without a place on the boards', () => {
    const nowhere = { globalRank: null, regionRank: null, valhallan: null }

    expect(tiersIn(currentSeason, nowhere)).toEqual(['Diamond', 'Diamond', 'Diamond'])
  })
})
