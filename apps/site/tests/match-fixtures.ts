import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { MatchDetailContract, MatchInsights } from '@brawltome/contracts'
import type { ReplayTimelineInput } from '@brawltome/replay-core'

// the match page's fixtures: insights the match-insights module worked out from four anonymised lines, and the
// playback timelines the replays module trimmed from two of them. both modules have tests that fail when these go stale

export type InsightsFixture = 'duel-a' | 'duel-b' | 'doubles-a' | 'doubles-b'
export type PlaybackFixture = 'duel-a' | 'doubles-b'

const fixtureFolder = resolve(import.meta.dir, 'fixtures')

export function readInsights(name: InsightsFixture): MatchInsights {
  return JSON.parse(readFileSync(resolve(fixtureFolder, `${name}.insights.json`), 'utf8')) as MatchInsights
}

// the timeline as the site serves it, unparsed
export function readPlayback(name: PlaybackFixture): unknown {
  return JSON.parse(gunzipSync(readFileSync(resolve(fixtureFolder, `${name}.playback.json.gz`))).toString('utf8'))
}

export type TeamKoMatch = { insights: MatchInsights; timeline: ReplayTimelineInput }

// a 2v2 with team damage on: slot 4 knocks out its teammate 3 and slot 2 gets a KO long after its last hit. as the API
// answered it, anonymised and without its animations, input and moving art
export function readTeamKoMatch(): TeamKoMatch {
  const file = readFileSync(resolve(fixtureFolder, 'team-ko.match.json.gz'))

  return JSON.parse(gunzipSync(file).toString('utf8')) as TeamKoMatch
}

export function matchDetailOf(name: InsightsFixture, art: MatchDetailContract['art']): MatchDetailContract {
  const insights = readInsights(name)
  const { summary } = insights

  return {
    id: '6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e6f',
    patch: summary.patch,
    mapName: summary.mapName,
    modeName: summary.modeName,
    isRanked: true,
    isCustom: false,
    durationMs: summary.durationMs,
    parsedAt: '2026-11-13T20:00:00.000Z',
    mapPictureUrl: null,
    queue: 'ranked',
    hasTeams: summary.players.length > 2,
    hasTeamDamage: false,
    stocks: 3,
    isReliable: true,
    failedChecks: [],
    players: [],
    replay: { available: true, patch: summary.patch, fileName: 'match.replay' },
    insights,
    art,
    playbackPath: '/match/6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e6f/playback/main-1/1',
    isReading: false,
    timelinePath: '/match/6f9a7f4e-3c1d-4b2a-9e8f-1a2b3c4d5e6f/timeline/main-1/5',
  }
}
