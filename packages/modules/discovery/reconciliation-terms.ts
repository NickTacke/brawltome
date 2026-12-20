import { createHash } from 'node:crypto'
import type { Queryable } from '@brawltome/foundation'
import type {
  ClanDiscoveryFact,
  PlayerDiscoveryFact,
  ProjectionOwner,
  ProjectionSnapshotStream,
  ReconciliationDifference,
} from './model'
import { normalizeDiscoveryTerm, playerSearchTerms } from './model'

export type ReconciliationSnapshot =
  | { owner: 'player'; stream: ProjectionSnapshotStream<PlayerDiscoveryFact> }
  | { owner: 'clan'; stream: ProjectionSnapshotStream<ClanDiscoveryFact> }

export const maxPersistedReconciliationDifferences = 1_000

type ComparableTerm = {
  entityId: number
  termKind: string
  displayTerm: string
  normalizedTerm: string
  canonicalName: string
  region: string | null
  rating: number | null
  viewCount: number | null
  bestLegendNameKey: string | null
  clanXp: string | null
  memberCount: number | null
}

type TermGroup = { entityId: number; terms: ComparableTerm[] }

type ProjectedTermRow = {
  entity_id: number
  term_kind: string
  display_term: string
  normalized_term: string
  canonical_name: string
  region: string | null
  rating: number | null
  view_count: number | null
  best_legend_name_key: string | null
  clan_xp: string | null
  member_count: number | null
}

function compareText(left: string, right: string): number {
  return Buffer.compare(Buffer.from(left), Buffer.from(right))
}

function compareTerms(left: ComparableTerm, right: ComparableTerm): number {
  return (
    left.entityId - right.entityId ||
    compareText(left.termKind, right.termKind) ||
    compareText(left.normalizedTerm, right.normalizedTerm) ||
    compareText(left.displayTerm, right.displayTerm)
  )
}

async function* expectedPlayerTermGroups(
  stream: ProjectionSnapshotStream<PlayerDiscoveryFact>,
  onFact: () => void,
): AsyncGenerator<TermGroup, void> {
  let priorEntityId = 0

  for await (const fact of stream.facts()) {
    onFact()

    if (fact.brawlhallaId <= priorEntityId) {
      throw new Error('Player reconciliation stream must be strictly ordered')
    }

    priorEntityId = fact.brawlhallaId

    const terms = playerSearchTerms(fact)
      .map((term) => ({
        entityId: fact.brawlhallaId,
        termKind: term.kind,
        displayTerm: term.display,
        normalizedTerm: term.normalized,
        canonicalName: fact.name,
        region: fact.region,
        rating: fact.rating,
        viewCount: fact.viewCount,
        bestLegendNameKey: fact.bestLegendNameKey,
        clanXp: null,
        memberCount: null,
      }))
      .sort(compareTerms)

    if (terms.length > 0) {
      yield { entityId: fact.brawlhallaId, terms }
    }
  }
}

function clanTerm(fact: ClanDiscoveryFact, normalizedTerm: string): ComparableTerm {
  return {
    entityId: fact.clanId,
    termKind: 'canonical',
    displayTerm: fact.clanName,
    normalizedTerm,
    canonicalName: fact.clanName,
    region: null,
    rating: null,
    viewCount: null,
    bestLegendNameKey: null,
    clanXp: fact.clanXp,
    memberCount: fact.memberCount,
  }
}

async function* expectedClanTermGroups(
  stream: ProjectionSnapshotStream<ClanDiscoveryFact>,
  onFact: () => void,
): AsyncGenerator<TermGroup, void> {
  let priorEntityId = 0

  for await (const fact of stream.facts()) {
    onFact()

    if (fact.clanId <= priorEntityId) {
      throw new Error('Clan reconciliation stream must be strictly ordered')
    }

    priorEntityId = fact.clanId
    const normalizedTerm = normalizeDiscoveryTerm(fact.clanName)

    if (!normalizedTerm) {
      continue
    }

    yield { entityId: fact.clanId, terms: [clanTerm(fact, normalizedTerm)] }
  }
}

function expectedTermGroups(snapshot: ReconciliationSnapshot, onFact: () => void): AsyncGenerator<TermGroup, void> {
  if (snapshot.owner === 'player') {
    return expectedPlayerTermGroups(snapshot.stream, onFact)
  }

  return expectedClanTermGroups(snapshot.stream, onFact)
}

function comparableTerm(row: ProjectedTermRow): ComparableTerm {
  return {
    entityId: row.entity_id,
    termKind: row.term_kind,
    displayTerm: row.display_term,
    normalizedTerm: row.normalized_term,
    canonicalName: row.canonical_name,
    region: row.region,
    rating: row.rating,
    viewCount: row.view_count,
    bestLegendNameKey: row.best_legend_name_key,
    clanXp: row.clan_xp,
    memberCount: row.member_count,
  }
}

async function* projectedTermGroups(sql: Queryable, owner: ProjectionOwner): AsyncGenerator<TermGroup, void> {
  let entityId: number | null = null
  let terms: ComparableTerm[] = []

  const query = sql<ProjectedTermRow[]>`
    SELECT term.entity_id, term.term_kind, term.display_term, term.normalized_term,
           term.canonical_name, term.region, term.rating, term.view_count,
           term.best_legend_name_key, term.clan_xp::text, term.member_count
    FROM discovery.terms term
    JOIN discovery.generations generation
      ON generation.entity_kind = term.entity_kind
     AND generation.generation_id = term.generation_id AND generation.active
    WHERE term.entity_kind = ${owner}
    ORDER BY term.entity_id, term.term_kind COLLATE "C", term.normalized_term COLLATE "C",
             term.display_term COLLATE "C"
  `

  for await (const rows of query.cursor(1_000)) {
    for (const row of rows) {
      if (entityId !== null && row.entity_id !== entityId) {
        yield { entityId, terms }
        terms = []
      }

      entityId = row.entity_id
      terms.push(comparableTerm(row))
    }
  }

  if (entityId !== null) {
    yield { entityId, terms }
  }
}

function termHasher() {
  const hash = createHash('sha256')
  let first = true

  hash.update('[')

  return {
    update(terms: ComparableTerm[]) {
      for (const term of terms) {
        if (!first) {
          hash.update(',')
        }

        hash.update(JSON.stringify(term))
        first = false
      }
    },
    digest: () => hash.update(']').digest('hex'),
  }
}

function sameTerms(left: ComparableTerm[], right: ComparableTerm[]): boolean {
  return (
    left.length === right.length && left.every((term, index) => JSON.stringify(term) === JSON.stringify(right[index]))
  )
}

// the lowest entity id either side holds next, as both sides come in entity order
function nextEntityId(expected: TermGroup | null, projected: TermGroup | null): number {
  const entityIds = [expected?.entityId, projected?.entityId].filter((entityId) => entityId !== undefined)

  return Math.min(...entityIds)
}

function differenceKind(
  expectedTerms: ComparableTerm[] | null,
  projectedTerms: ComparableTerm[] | null,
): ReconciliationDifference['kind'] {
  if (!expectedTerms) {
    return 'unexpected'
  }

  return projectedTerms ? 'mismatched' : 'missing'
}

export async function compareProjection(sql: Queryable, snapshot: ReconciliationSnapshot) {
  let sourceFactCount = 0
  const expected = expectedTermGroups(snapshot, () => sourceFactCount++)
  const projected = projectedTermGroups(sql, snapshot.owner)
  const expectedHash = termHasher()
  const projectedHash = termHasher()

  const details: Array<
    ReconciliationDifference & { expected: ComparableTerm[] | null; projected: ComparableTerm[] | null }
  > = []

  let differenceCount = 0
  let projectedCount = 0
  let expectedGroup = await expected.next()
  let projectedGroup = await projected.next()

  for (;;) {
    const expectedNext = expectedGroup.done ? null : expectedGroup.value
    const projectedNext = projectedGroup.done ? null : projectedGroup.value

    if (!expectedNext && !projectedNext) {
      break
    }

    const entityId = nextEntityId(expectedNext, projectedNext)
    const expectedTerms = expectedNext?.entityId === entityId ? expectedNext.terms : null
    const projectedTerms = projectedNext?.entityId === entityId ? projectedNext.terms : null

    if (expectedTerms) {
      expectedHash.update(expectedTerms)
      expectedGroup = await expected.next()
    }

    if (projectedTerms) {
      projectedHash.update(projectedTerms)
      projectedCount++
      projectedGroup = await projected.next()
    }

    if (expectedTerms && projectedTerms && sameTerms(expectedTerms, projectedTerms)) {
      continue
    }

    differenceCount++
    if (details.length === maxPersistedReconciliationDifferences) {
      continue
    }

    details.push({
      entityId,
      kind: differenceKind(expectedTerms, projectedTerms),
      expected: expectedTerms,
      projected: projectedTerms,
    })
  }

  return {
    expectedHash: expectedHash.digest(),
    projectedHash: projectedHash.digest(),
    sourceFactCount,
    projectedCount,
    differenceCount,
    details,
  }
}
