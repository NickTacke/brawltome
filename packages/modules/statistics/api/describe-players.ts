import type { LegendPlayerContract } from '@brawltome/contracts'
import type { LegendLook, PlayerRuntime, PlayerStandings, PlayerStandingsReader } from '@brawltome/player'
import { mapMainLegend, officialTier, readPlayerGuilds } from '@brawltome/player'

type BoardPlayer = Pick<LegendLook, 'brawlhallaId' | 'region' | 'mostPlayedLegendId'>
export type PlayerDetails = Pick<LegendPlayerContract, 'player'> & { tier: string | null }

// a tier of an earlier season says nothing about this one
function currentTier(standings: PlayerStandings | undefined, season: number, isListedValhallan: boolean) {
  const standing = standings?.oneVsOne

  return standing?.season === season ? officialTier(standing.tier, isListedValhallan) : null
}

// who the players of a board are, by id
export async function describePlayers(
  { database, player: others }: PlayerRuntime,
  standingsReader: PlayerStandingsReader,
  players: readonly BoardPlayer[],
): Promise<Map<number, PlayerDetails>> {
  const ids = players.map(({ brawlhallaId }) => brawlhallaId)

  const [{ season, players: known }, guildById, placesById] = await Promise.all([
    standingsReader.standingsOf(ids),
    readPlayerGuilds(database.sql, ids),
    others.readBoardPlaces(players),
  ])

  const standingsById = new Map(known.map((standings) => [standings.brawlhallaId, standings]))

  return new Map(
    players.map(({ brawlhallaId, mostPlayedLegendId }) => {
      const standings = standingsById.get(brawlhallaId)
      const isListedValhallan = placesById.get(brawlhallaId)?.valhallan?.oneVsOne === true

      const player = {
        brawlhallaId,
        name: standings?.name ?? null,
        mainLegend: mapMainLegend(mostPlayedLegendId),
        guild: guildById.get(brawlhallaId) ?? null,
      }

      return [brawlhallaId, { player, tier: currentTier(standings, season, isListedValhallan) }]
    }),
  )
}
