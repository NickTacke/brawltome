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

// only the id proves the mapping, brawlhalla's steam search answers with an empty name since 2026-11
function isCanonicalSearchResult(value: unknown): value is { brawlhalla_id: number; name?: string } {
  if (!value || typeof value !== 'object') {
    return false
  }

  const result = value as Record<string, unknown>
  const hasValidId = Number.isSafeInteger(result.brawlhalla_id) && (result.brawlhalla_id as number) > 0
  const hasValidName = result.name === undefined || typeof result.name === 'string'

  return hasValidId && hasValidName
}
