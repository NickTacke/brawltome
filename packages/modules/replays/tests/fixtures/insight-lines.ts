import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'

// real anonymised ranked matches, two 1v1s and two 2v2s, shared with the match-insights module's tests

export const insightFixtureNames = ['duel-a', 'duel-b', 'doubles-a', 'doubles-b'] as const

export type InsightFixtureName = (typeof insightFixtureNames)[number]

type Line = {
  match: { rules: { mode: { id: number; name: string } } }
  timeline: Record<string, unknown>
}

const fixtureFolder = resolve(import.meta.dir, '../../../match-insights/tests/fixtures')

/** A fixture's line as text, the way the worker sends it; the 1v1 duel-a unless named. */
export function insightLine(name: InsightFixtureName = 'duel-a'): string {
  return gunzipSync(readFileSync(resolve(fixtureFolder, `${name}.line.gz`))).toString('utf8')
}

function readLine(): Line {
  return JSON.parse(insightLine()) as Line
}

/** The same 1v1, played as a timed match, which the match page wasn't designed for. */
export function timedLine(): string {
  const line = readLine()

  line.match.rules.mode = { id: 1, name: 'Time' }

  return JSON.stringify(line)
}

/** The same 1v1 with its players' state missing, so its insights can't be worked out. */
export function brokenLine(): string {
  const line = readLine()

  delete line.timeline.state

  return JSON.stringify(line)
}
