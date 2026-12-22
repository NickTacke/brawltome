import type { LeaderboardEntry, LeaderboardIdentity } from '@brawltome/contracts'
import type { PlayerGuild } from '@brawltome/player'
import { contestantsOf } from './enrich-leaderboard-entries'

type GuildById = ReadonlyMap<number, PlayerGuild>
export type ReadGuilds = (brawlhallaIds: readonly number[]) => Promise<GuildById>

function identityWithGuilds(identity: LeaderboardIdentity, guildById: GuildById): LeaderboardIdentity {
  const guildOf = (brawlhallaId: number) => guildById.get(brawlhallaId) ?? null

  if (identity.type === 'fixed-two-vs-two-team') {
    const [first, second] = identity.players

    return {
      ...identity,
      players: [
        { ...first, guild: guildOf(first.brawlhallaId) },
        { ...second, guild: guildOf(second.brawlhallaId) },
      ],
    }
  }

  return { ...identity, player: { ...identity.player, guild: guildOf(identity.player.brawlhallaId) } }
}

export async function addGuilds(
  entries: ReadonlyArray<Pick<LeaderboardEntry, 'identity'>>,
  readGuilds: ReadGuilds,
): Promise<Array<Pick<LeaderboardEntry, 'identity'>>> {
  const contestants = entries.flatMap(({ identity }) => contestantsOf(identity))
  const guildById = await readGuilds(contestants.map(({ brawlhallaId }) => brawlhallaId))

  return entries.map((entry) => ({ ...entry, identity: identityWithGuilds(entry.identity, guildById) }))
}
