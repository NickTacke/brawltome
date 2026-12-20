export interface SteamPlayerEvidence {
  brawlhallaId: number
  name: string | null
  checkedAt: Date
  source: 'brawlhalla-v0-steam-search'
}

export interface SteamPlayerEvidenceResolver {
  resolve(steamId: string): Promise<SteamPlayerEvidence | null>
}

export interface SteamPlayerSearchSource {
  searchBySteamId(steamId: string, options: { caller: 'background' }): Promise<unknown>
}

export function createSteamPlayerEvidenceResolver(
  source: SteamPlayerSearchSource,
  now: () => Date = () => new Date(),
): SteamPlayerEvidenceResolver {
  return {
    async resolve(steamId) {
      const result = await source.searchBySteamId(steamId, { caller: 'background' })

      // a steam account without brawlhalla gets an empty list, not a 404
      const hasNoAccount = result === null || (Array.isArray(result) && result.length === 0)

      if (hasNoAccount) {
        return null
      }

      if (!isCanonicalSearchResult(result)) {
        throw new Error('Malformed Steam player evidence')
      }

      const name = result.name?.trim() ? result.name : null

      return {
        brawlhallaId: result.brawlhalla_id,
        name,
        checkedAt: now(),
        source: 'brawlhalla-v0-steam-search',
      }
    },
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// only the id proves the mapping, brawlhalla's steam search answers with an empty name since 2026-11
function isCanonicalSearchResult(value: unknown): value is { brawlhalla_id: number; name?: string } {
  if (!isRecord(value)) {
    return false
  }

  const { brawlhalla_id: brawlhallaId, name } = value
  const hasValidId = typeof brawlhallaId === 'number' && Number.isSafeInteger(brawlhallaId) && brawlhallaId > 0
  const hasValidName = name === undefined || typeof name === 'string'

  return hasValidId && hasValidName
}
