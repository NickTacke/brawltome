type Look = { brawlhallaId: number; observedAt: Date }

// a player can come from several sources, and then only the newest counts
export function newestLooks<Seen extends Look>(...sources: Seen[][]): Seen[] {
  const newestById = new Map<number, Seen>()

  for (const look of sources.flat()) {
    const known = newestById.get(look.brawlhallaId)

    if (!known || known.observedAt < look.observedAt) {
      newestById.set(look.brawlhallaId, look)
    }
  }

  return [...newestById.values()]
}
