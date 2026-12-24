export type PlayerDiscoveryFact = {
  brawlhallaId: number
  name: string
  region: string | null
  rating: number | null
  viewCount: number
  bestLegendNameKey: string | null
  aliases: string[]
}

export type PlayerDiscoveryEvent = {
  eventId: string
  brawlhallaId: number
  sourceVersion: number
  fact: PlayerDiscoveryFact | null
}

export type PlayerDiscoverySnapshotStream = {
  sourceVersion: number
  pendingEventCount: number
  oldestPendingAt: Date | null
  facts(): AsyncIterable<PlayerDiscoveryFact>
}

export interface PlayerDiscoverySource {
  pendingEvents(limit: number): Promise<PlayerDiscoveryEvent[]>
  acknowledgeEvents(eventIds: string[]): Promise<void>
  replayDeliveredEvents(eventIds: string[]): Promise<void>
  withSnapshot<T>(consume: (snapshot: PlayerDiscoverySnapshotStream) => Promise<T>): Promise<T>
  lag(): Promise<number>
}
