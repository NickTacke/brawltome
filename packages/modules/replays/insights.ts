import type { LevelLayout, MatchInsights } from '@brawltome/contracts'
import { levelLayoutSchema, matchInsightsSchema } from '@brawltome/contracts'
import type { ModuleLogger } from '@brawltome/foundation'
import { INSIGHTS_VERSION, readMatchInsights } from '@brawltome/match-insights'
import { z } from 'zod'
import { insightsKey } from './keys'
import { mapFilePathOf } from './match-map-file'
import type { StoredMatchRow } from './match-row'
import { findMatchRow } from './match-row'
import type { ReplaysDeps } from './model'
import type { ObjectStore } from './object-store'
import { gunzipJson, gzipJson, readStoredLine } from './stored-json'

// a match's insights are worked out from its stored line once, then kept in the private replays bucket. the key
// names the build, the version of the figures and the map layout, so a new one of any of them works them out again

type InsightsDeps = Pick<ReplaysDeps, 'database' | 'objectStore' | 'artStore' | 'logger'>

type InsightsMatch = Pick<StoredMatchRow, 'id' | 'build' | 'patch' | 'mapId'>

// null insights: the match was read and has none
type StoredInsights = { key: string; insights: MatchInsights | null }

type MapLayout = { path: string; layout: LevelLayout }

// the art export's map file; only its layout is read here
const mapFileSchema = z.object({ layout: levelLayoutSchema })

// worked out on the first read and again once stale. null for a match the page isn't designed for, or one without
// a stored line
export async function readMatchInsightsFor(deps: InsightsDeps, matchId: string): Promise<MatchInsights | null> {
  const match = await findMatchRow(deps.database.sql, matchId)

  if (!match) {
    return null
  }

  return insightsOf(deps, match)
}

export async function insightsOf(
  deps: InsightsDeps,
  match: InsightsMatch & Pick<StoredMatchRow, 'timelineKey' | 'insightsKey'>,
): Promise<MatchInsights | null> {
  const { timelineKey, insightsKey: keptKey } = match

  if (timelineKey) {
    return (await findInsights(deps, { ...match, timelineKey })).insights
  }

  // a match that gave up its line keeps the ones it had then, whatever its map's layout became since
  const kept = keptKey ? await readInsights(deps.objectStore, keptKey) : null

  return kept?.insights ?? null
}

// of a match with a line, worked out unless they are stored, and where they are
export async function findInsights(
  deps: InsightsDeps,
  match: InsightsMatch & { timelineKey: string },
): Promise<StoredInsights> {
  const layoutPath = await layoutPathOf(deps, match)
  const stored = await readInsights(deps.objectStore, keyOf(match, layoutPath))

  if (stored) {
    return stored
  }

  const layout = layoutPath ? await readLayout(deps, layoutPath) : null

  // a map file that doesn't read is logged, and the match is read as if its map had no layout yet
  if (layoutPath && !layout) {
    return insightsWithoutLayout(deps.objectStore, match, match.timelineKey)
  }

  return workOutInsights(deps.objectStore, match, match.timelineKey, layout)
}

export function logInsightsFailure(logger: ModuleLogger, matchId: string, error: unknown): void {
  logger.error('replays.insights.failed', error, { matchId })
}

// the map file the art export drew this match's map with, for its patch; none without an art bucket
async function layoutPathOf(deps: InsightsDeps, match: InsightsMatch): Promise<string | null> {
  if (!deps.artStore) {
    return null
  }

  return mapFilePathOf(deps.database.sql, match)
}

function keyOf(match: InsightsMatch, layoutPath: string | null): string {
  return insightsKey(match.id, match.build, INSIGHTS_VERSION, layoutPath)
}

// null when none are stored there. a match without insights has that stored too, so its line isn't read again on
// every visit
async function readInsights(objectStore: ObjectStore, key: string): Promise<StoredInsights | null> {
  const bytes = await objectStore.get(key)

  if (!bytes) {
    return null
  }

  // a stored file that no longer reads as insights is worked out again
  const stored = matchInsightsSchema.nullable().safeParse(gunzipJson(bytes))

  return stored.success ? { key, insights: stored.data } : null
}

async function readLayout(
  { artStore, logger }: Pick<InsightsDeps, 'artStore' | 'logger'>,
  path: string,
): Promise<MapLayout | null> {
  const bytes = await artStore?.get(path)
  const mapFile = bytes ? mapFileSchema.safeParse(parseJson(bytes)) : null

  if (mapFile?.success) {
    return { path, layout: mapFile.data.layout }
  }

  const reason = mapFile ? mapFile.error.message : 'the art bucket has no such file'

  logger.error('replays.map_layout.unreadable', undefined, { path, reason })

  return null
}

function parseJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return undefined
  }
}

async function insightsWithoutLayout(
  objectStore: ObjectStore,
  match: InsightsMatch,
  timelineKey: string,
): Promise<StoredInsights> {
  const stored = await readInsights(objectStore, keyOf(match, null))

  return stored ?? workOutInsights(objectStore, match, timelineKey, null)
}

async function workOutInsights(
  objectStore: ObjectStore,
  match: InsightsMatch,
  timelineKey: string,
  layout: MapLayout | null,
): Promise<StoredInsights> {
  const line = await readStoredLine(objectStore, timelineKey)
  const insights = readMatchInsights(line, layout?.layout ?? null)
  const key = keyOf(match, layout?.path ?? null)

  await objectStore.put(key, gzipJson(insights), 'application/gzip')

  return { key, insights }
}
