import type { LeaderboardOutput } from '@brawltome/contracts'
import { parseLeaderboardOutput } from '@brawltome/contracts'
import type { PlayerReferenceQueries } from '@brawltome/player'
import type { RankingQueries } from '../domain/leaderboard-views'
import type { ReadGuilds } from './add-guilds'
import { addGuilds } from './add-guilds'
import { enrichLeaderboardEntries } from './enrich-leaderboard-entries'

type PlayerReads = { references: PlayerReferenceQueries; readGuilds: ReadGuilds }

export async function readNamedLeaderboard(
  rankingQueries: Pick<RankingQueries, 'getLeaderboard'>,
  { references, readGuilds }: PlayerReads,
  input: Parameters<RankingQueries['getLeaderboard']>[0],
): Promise<LeaderboardOutput> {
  const output = parseLeaderboardOutput(await rankingQueries.getLeaderboard(input))

  if (output.status === 'unavailable') {
    return output
  }

  const named = await enrichLeaderboardEntries(output.entries, references)
  const entries = await addGuilds(named, readGuilds)

  return parseLeaderboardOutput({ ...output, entries })
}
