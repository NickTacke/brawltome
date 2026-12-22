type ClanTier = { tier: number; memberLimit: number }

// the xp a guild needs in all for each tier above the first, as in the game's own files. the best tier comes first
const tiers: ReadonlyArray<ClanTier & { fromXp: number }> = [
  { tier: 5, memberLimit: 200, fromXp: 3_020_000 },
  { tier: 4, memberLimit: 150, fromXp: 1_020_000 },
  { tier: 3, memberLimit: 100, fromXp: 220_000 },
  { tier: 2, memberLimit: 50, fromXp: 20_000 },
]

const lowestTier: ClanTier = { tier: 1, memberLimit: 15 }

// goes by the current xp, without the xp from before the game reworked guilds
export function tierOfClan(clanXp: string): ClanTier {
  const { tier, memberLimit } = tiers.find(({ fromXp }) => Number(clanXp) >= fromXp) ?? lowestTier

  return { tier, memberLimit }
}
