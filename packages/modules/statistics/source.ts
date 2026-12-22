type SourceRecord = Record<string, unknown>

const MAX_LEGENDS = 100

function isSourceRecord(value: unknown): value is SourceRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function record(value: unknown, path: string): SourceRecord {
  if (!isSourceRecord(value)) {
    throw new Error(`${path} must be an object`)
  }

  return value
}

function integer(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${path} must be a non-negative safe integer`)
  }

  return value
}

function positiveInteger(value: unknown, path: string): number {
  const result = integer(value, path)

  if (result === 0) {
    throw new Error(`${path} must be positive`)
  }

  return result
}

function text(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.length === 0 || !/[^\p{Separator}\p{Format}]/u.test(value)) {
    throw new Error(`${path} must contain visible text`)
  }

  return value
}

function optionalText(value: unknown, path: string): string | null {
  return value === undefined || value === null ? null : text(value, path)
}

// statistics never reads a legend's tier, so a missing or blank one must not cost the player's whole observation
function optionalLegendTier(value: unknown, path: string): string | null {
  if (typeof value === 'string' && value.trim() === '') {
    return null
  }

  return optionalText(value, path)
}

function array(value: unknown, path: string, maximumLength?: number): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`${path} must be an array`)
  }

  if (maximumLength !== undefined && value.length > maximumLength) {
    throw new Error(`${path} must contain at most ${maximumLength} entries`)
  }

  return value
}

function player(source: SourceRecord, requestedBrawlhallaId: number, path: string): number {
  const brawlhallaId = positiveInteger(source.brawlhalla_id, `${path}.brawlhalla_id`)

  if (brawlhallaId !== requestedBrawlhallaId) {
    throw new Error(`${path} has an unexpected player ID`)
  }

  text(source.name, `${path}.name`)
  for (const forbidden of ['teams', 'team', 'guild', 'clan']) {
    if (forbidden in source) {
      throw new Error(`${path} cannot contain ${forbidden} data`)
    }
  }

  return brawlhallaId
}

function gamesAndWins(source: SourceRecord, path: string) {
  const games = integer(source.games, `${path}.games`)
  const wins = integer(source.wins, `${path}.wins`)

  if (wins > games) {
    throw new Error(`${path}.wins cannot exceed games`)
  }

  return { games, wins }
}

export type RankedEvidence = {
  brawlhallaId: number
  games: number
  wins: number
  rating: number
  peakRating: number
  tier: string | null
  region: string
  legends: Array<{
    legendId: number
    games: number
    wins: number
    rating: number
    peakRating: number
    tier: string | null
  }>
}

export function decodeRankedEvidence(payload: unknown, requestedBrawlhallaId: number): RankedEvidence {
  const source = record(payload, 'ranked evidence')
  const brawlhallaId = player(source, requestedBrawlhallaId, 'ranked evidence')

  array(source.region_ranks, 'ranked evidence.region_ranks')
  const legendIds = new Set<number>()

  const legends = array(source.legends, 'ranked evidence.legends', MAX_LEGENDS).map((value, index) => {
    const path = `ranked evidence.legends[${index}]`
    const legend = record(value, path)
    const legendId = positiveInteger(legend.legend_id, `${path}.legend_id`)

    if (legendIds.has(legendId)) {
      throw new Error(`ranked evidence contains duplicate legend ${legendId}`)
    }

    legendIds.add(legendId)

    return {
      legendId,
      ...gamesAndWins(legend, path),
      rating: integer(legend.rating, `${path}.rating`),
      peakRating: integer(legend.peak_rating, `${path}.peak_rating`),
      tier: optionalLegendTier(legend.tier, `${path}.tier`),
    }
  })

  return {
    brawlhallaId,
    ...gamesAndWins(source, 'ranked evidence'),
    rating: integer(source.rating, 'ranked evidence.rating'),
    peakRating: integer(source.peak_rating, 'ranked evidence.peak_rating'),
    tier: optionalText(source.tier, 'ranked evidence.tier'),
    region: text(source.region, 'ranked evidence.region'),
    legends,
  }
}
