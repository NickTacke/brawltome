import type { Sql } from '@brawltome/foundation'
import type { ArtReadDeps } from './art-read'
import type { MapRef } from './map-picture'

// the map file the art export drew a map with on a patch: the level's layout, background and platform art. a match
// page draws the level from it before the match's own art is there

export async function mapFilePathOf(sql: Sql, map: MapRef): Promise<string | null> {
  const [mapFile] = await sql<Array<{ path: string }>>`
    SELECT path FROM replays.map_files WHERE patch = ${map.patch} AND map_id = ${map.mapId}
  `

  return mapFile?.path ?? null
}

// null for a map not drawn on the match's patch yet, and without a public art bucket
export async function mapFileUrlOf(
  deps: Pick<ArtReadDeps, 'database' | 'artBaseUrl'>,
  map: MapRef,
): Promise<string | null> {
  if (!deps.artBaseUrl) {
    return null
  }

  const path = await mapFilePathOf(deps.database.sql, map)

  return path ? `${deps.artBaseUrl}/${path}` : null
}
