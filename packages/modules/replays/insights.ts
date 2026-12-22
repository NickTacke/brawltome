import type { LevelLayout, MatchInsights } from '@brawltome/contracts'
import { levelLayoutSchema, matchInsightsSchema } from '@brawltome/contracts'
import type { ModuleLogger } from '@brawltome/foundation'
import { INSIGHTS_VERSION, readMatchInsights } from '@brawltome/match-insights'
import { z } from 'zod'
import { insightsKey } from './keys'
import type { StoredMatchRow } from './match-row'
import { findMatchRow } from './match-row'
import type { ReplaysDeps } from './model'
import type { ObjectStore } from './object-store'
import { gunzipJson, gzipJson, readStoredLine } from './stored-json'

// a match's insights are worked out from its stored line once, then kept in the private replays bucket. the key
// names the build, the version of the figures and the map layout, so a new one of any of them works them out again

type InsightsDeps = Pick<ReplaysDeps, 'database' | 'objectStore' | 'artStore' | 'logger'>

type InsightsMatch = Pick<StoredMatchRow, 'id' | 'build' | 'patch' | 'mapId' | 'timelineKey'>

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

export async function insightsOf(deps: InsightsDeps, match: InsightsMatch): Promise<MatchInsights | null> {
  const layoutPath = await layoutPathOf(deps, match)
  const stored = await storedInsights(deps.objectStore, match, layoutPath)

  if (stored !== 'missing') {
    return stored
  }

  // a match that gave up its line keeps the insights worked out before, also when its map had no layout yet then
  if (!match.timelineKey) {
    const withoutLayout = layoutPath ? await storedInsights(deps.objectStore, match, null) : 'missing'

    return withoutLayout === 'missing' ? null : withoutLayout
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

  const [mapFile] = await deps.database.sql<Array<{ path: string }>>`
    SELECT path FROM replays.map_files WHERE patch = ${match.patch} AND map_id = ${match.mapId}
  `

  return mapFile?.path ?? null
}

// stored null means the match was read and has no insights, so its line isn't read again on every visit
async function storedInsights(
  objectStore: ObjectStore,
  match: InsightsMatch,
  layoutPath: string | null,
): Promise<MatchInsights | null | 'missing'> {
  const bytes = await objectStore.get(insightsKey(match.id, match.build, INSIGHTS_VERSION, layoutPath))

  if (!bytes) {
    return 'missing'
  }

  // a stored file that no longer reads as insights is worked out again
  const stored = matchInsightsSchema.nullable().safeParse(gunzipJson(bytes))

  return stored.success ? stored.data : 'missing'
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
): Promise<MatchInsights | null> {
  const stored = await storedInsights(objectStore, match, null)

  if (stored !== 'missing') {
    return stored
  }

  return workOutInsights(objectStore, match, timelineKey, null)
}

async function workOutInsights(
  objectStore: ObjectStore,
  match: InsightsMatch,
  timelineKey: string,
  layout: MapLayout | null,
): Promise<MatchInsights | null> {
  const line = await readStoredLine(objectStore, timelineKey)
  const insights = readMatchInsights(line, layout?.layout ?? null)
  const key = insightsKey(match.id, match.build, INSIGHTS_VERSION, layout?.path ?? null)

  await objectStore.put(key, gzipJson(insights), 'application/gzip')

  return insights
}
