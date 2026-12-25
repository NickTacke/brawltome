import type { PlayerDiscoveryFact, PlayerDiscoverySource } from '../../domain/discovery-facts'

export function readPlayerFacts(source: PlayerDiscoverySource): Promise<PlayerDiscoveryFact[]> {
  return source.withSnapshot((snapshot) => Array.fromAsync(snapshot.facts()))
}

export async function playerFactsById(source: PlayerDiscoverySource): Promise<Map<number, PlayerDiscoveryFact>> {
  const facts = await readPlayerFacts(source)

  return new Map(facts.map((fact) => [fact.brawlhallaId, fact]))
}
