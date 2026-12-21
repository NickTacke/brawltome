import type { JobContract } from '@brawltome/queue'
import { hasOnlyFields, isPositiveInteger, readPayloadObject } from '@brawltome/queue'

export const statisticsCollectionKinds = ['statistics-ranked-collection', 'statistics-lifetime-collection'] as const
export type StatisticsCollectionKind = (typeof statisticsCollectionKinds)[number]
export type StatisticsPublicationKind = 'statistics-publication'
export type StatisticsLegendMetaPublicationKind = 'statistics-legend-meta-publication'
export type StatisticsCollectionPayload = { cohortId: string; brawlhallaId: number }
export type StatisticsPublicationPayload = { generationId: string; product: 'ranked' | 'lifetime' }
export type StatisticsLegendMetaPublicationPayload = { generationId: string }

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidPattern.test(value)
}

function parseCollectionPayload(value: unknown): StatisticsCollectionPayload {
  const { cohortId, brawlhallaId } = readPayloadObject(value, 'statistics collection')

  if (!isUuid(cohortId)) {
    throw new Error('statistics collection cohortId must be a UUID')
  }

  if (!isPositiveInteger(brawlhallaId)) {
    throw new Error('statistics collection brawlhallaId must be a positive safe integer')
  }

  return { cohortId, brawlhallaId }
}

export function statisticsCollectionContract(kind: StatisticsCollectionKind): JobContract<StatisticsCollectionPayload> {
  return { kind, workClasses: ['global-statistics'], parsePayload: parseCollectionPayload }
}

function parsePublicationPayload(value: unknown): StatisticsPublicationPayload {
  const payload = readPayloadObject(value, 'statistics publication')
  const { generationId, product } = payload

  if (!isUuid(generationId)) {
    throw new Error('statistics publication generationId must be a UUID')
  }

  if (product !== 'ranked' && product !== 'lifetime') {
    throw new Error('statistics publication product is unsupported')
  }

  if (!hasOnlyFields(payload, ['generationId', 'product'])) {
    throw new Error('statistics publication payload has unexpected fields')
  }

  return { generationId, product }
}

export const statisticsPublicationContract: JobContract<StatisticsPublicationPayload> & {
  kind: StatisticsPublicationKind
} = {
  kind: 'statistics-publication',
  workClasses: ['global-statistics'],
  parsePayload: parsePublicationPayload,
}

function parseLegendMetaPublicationPayload(value: unknown): StatisticsLegendMetaPublicationPayload {
  const payload = readPayloadObject(value, 'Statistics Legend Meta publication')
  const { generationId } = payload

  if (!isUuid(generationId)) {
    throw new Error('Statistics Legend Meta publication generationId must be a UUID')
  }

  if (!hasOnlyFields(payload, ['generationId'])) {
    throw new Error('Statistics Legend Meta publication payload has unexpected fields')
  }

  return { generationId }
}

export const statisticsLegendMetaPublicationContract: JobContract<StatisticsLegendMetaPublicationPayload> & {
  kind: StatisticsLegendMetaPublicationKind
} = {
  kind: 'statistics-legend-meta-publication',
  workClasses: ['global-statistics'],
  parsePayload: parseLegendMetaPublicationPayload,
}
