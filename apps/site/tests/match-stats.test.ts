import { describe, expect, test } from 'bun:test'
import { matchPlayersOf } from '../src/components/match/match-players'
import { killingHitsOf, readMatchStory } from '../src/components/match/page/match-story'
import { readTeamHits } from '../src/components/match/page/replay/team-hits'
import { readTeamDamage } from '../src/components/match/page/stats/team-damage'
import { readInsights, readTeamKoMatch } from './match-fixtures'

const insights = readInsights('duel-a')
const story = readMatchStory(insights)

describe('the KOs', () => {
  test('each name the hits that took the stock', () => {
    expect(story.kos.length).toBeGreaterThan(0)
    expect(story.kos.every((ko) => killingHitsOf(ko).length > 0)).toBe(true)
  })

  test('name the one move when no opening is credited', () => {
    const [ko] = story.kos

    if (!ko) {
      throw new Error('the fixture has no KO')
    }

    expect(killingHitsOf({ ...ko, opening: null, code: 'sAir', weapon: 'Sword' })).toMatchObject([
      { code: 'sAir', weapon: 'Sword' },
    ])
  })

  test('belong to the opening whose last hit sent them out, also a while after it', () => {
    const { insights: read, timeline } = readTeamKoMatch()
    const own = readMatchStory(read, readTeamHits(timeline))
    const late = own.kos.find((each) => each.timeMs === 110_752)

    expect(late).toMatchObject({ opening: { attacker: 2, target: 3, endMs: 108_192 } })
  })
})

describe('team damage', () => {
  test('marks the move that took the teammate out, and no other', () => {
    const { insights: read, timeline } = readTeamKoMatch()
    const teamHits = readTeamHits(timeline)
    const own = readMatchStory(read, teamHits)
    const ko = own.kos.find(({ isByTeammate }) => isByTeammate)
    const damage = readTeamDamage(matchPlayersOf(read), own, teamHits)
    const taken = damage.flatMap(({ moves }) => moves).filter((move) => move.ko !== null)

    expect(taken).toHaveLength(1)
    expect(taken[0]).toMatchObject({ hit: { attacker: 4, target: 3, timeMs: 38_464, code: 'nLight' }, ko })

    for (const { player, damage: dealt, moves } of damage) {
      expect(dealt).toBe(player.insight.oddities.friendlyDamage)
      expect(moves.reduce((sum, { hit }) => sum + hit.damage, 0)).toBeCloseTo(dealt, 0)
    }
  })
})
