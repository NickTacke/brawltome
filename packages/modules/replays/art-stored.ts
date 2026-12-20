import type { Sql } from '@brawltome/foundation'

// once each; an upload that hasn't finished counts as not held
export async function unstoredArtPaths(sql: Sql, paths: string[]): Promise<string[]> {
  const uniquePaths = [...new Set(paths)]

  const stored = await sql<Array<{ path: string }>>`
    SELECT path FROM replays.art_files WHERE path = ANY(${uniquePaths}::text[]) AND state = 'stored'
  `

  const storedPaths = new Set(stored.map(({ path }) => path))

  return uniquePaths.filter((path) => !storedPaths.has(path))
}
