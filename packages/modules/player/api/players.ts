import { createKeyedOrInternalProcedure } from '@brawltome/api-keys'
import type { PlayerContract } from '@brawltome/contracts'
import {
  everyRegion,
  ladderAnswerSchema,
  ladderInputSchema,
  MAX_FOUND_PLAYERS,
  playerAnswerSchema,
  playerHistoryInputSchema,
  playerHistorySchema,
  playerInputSchema,
  playerSearchAnswerSchema,
  playerSearchInputSchema,
  playersAnswerSchema,
  playersInputSchema,
} from '@brawltome/contracts'
import type { RankedRegion } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import { createLadderReader } from '../db/ladder/read-ladder'
import type { createSeasonStartsReader } from '../db/ladder/read-season-starts'
import { createPlayerStandingsReader } from '../db/standings/player-standings-reader'
import { matchedOtherName } from '../domain/player-names'
import { invalidRequestMessage } from './invalid-request'
import { mapPlayer } from './map-player'
import { mapPlayerHistory } from './map-player-history'
import type { PlayerBoardPlaces, PlayerRuntime } from './runtime'

const tags = ['players']

const invalidRequest = { status: 400, message: 'The message names the field and what it takes' }
const playerNotFound = { status: 404, message: 'We never saw a player with this id' }

const nowhere: PlayerBoardPlaces = { globalRank: null, regionRank: null, valhallan: null }

function brawlhallaIdFrom(query: string): number | null {
  if (!/^\d+$/.test(query)) {
    return null
  }

  const input = playerInputSchema.safeParse({ id: Number(query) })

  return input.success ? input.data.id : null
}

function rankedRegionOf(region: string | undefined): RankedRegion | null {
  return rankedRegions.find((known) => known === region) ?? null
}

// what the docs describe and our own site calls too. it only reads what we store: no call goes to brawlhalla, and
// nobody is refreshed or counted as viewed
export function createPublicProcedures(
  runtime: PlayerRuntime,
  cachedSeasonStarts: ReturnType<typeof createSeasonStartsReader>,
) {
  const { database, player: others } = runtime
  const standings = createPlayerStandingsReader(database, cachedSeasonStarts)
  const readLadder = createLadderReader(database, cachedSeasonStarts)

  async function readPlayers(ids: readonly number[]): Promise<{ season: number; players: PlayerContract[] }> {
    const { season, players } = await standings.standingsOf(ids)

    if (players.length === 0) {
      return { season, players: [] }
    }

    const placesById = await others.readBoardPlaces(
      players.map(({ brawlhallaId, oneVsOne }) => ({ brawlhallaId, region: rankedRegionOf(oneVsOne?.region) })),
    )

    return {
      season,
      players: players.map((player) => mapPlayer(player, season, placesById.get(player.brawlhallaId) ?? nowhere)),
    }
  }

  async function isKnown(brawlhallaId: number): Promise<boolean> {
    const { players } = await standings.standingsOf([brawlhallaId])

    return players.length > 0
  }

  // oRPC checks the input after the middlewares ahead of .input(), so its refusal comes after the key and passes here
  const playerProcedure = createKeyedOrInternalProcedure(runtime)
    .errors({ INVALID_REQUEST: invalidRequest })
    .use(async ({ next, errors }) => {
      try {
        return await next()
      } catch (error) {
        const message = invalidRequestMessage(error)

        throw message === null ? error : errors.INVALID_REQUEST({ message })
      }
    })

  const byId = playerProcedure
    .route({
      method: 'GET',
      path: '/players/{id}',
      operationId: 'player.byId',
      summary: 'Get a player',
      description: 'Their names, and their ranked standing in every mode.',
      tags,
    })
    .errors({ PLAYER_NOT_FOUND: playerNotFound })
    .input(playerInputSchema)
    .output(playerAnswerSchema)
    .handler(async ({ input, errors }) => {
      const { season, players } = await readPlayers([input.id])
      const [player] = players

      if (!player) {
        throw errors.PLAYER_NOT_FOUND()
      }

      return { season, player }
    })

  const byIds = playerProcedure
    .route({
      method: 'GET',
      path: '/players',
      operationId: 'player.byIds',
      summary: 'Get many players',
      description:
        'Up to 100 players, in the order you ask for them. It counts as one request. Ids we never saw are left out.',
      tags,
    })
    .input(playersInputSchema)
    .output(playersAnswerSchema)
    .handler(({ input }) => readPlayers(input.ids))

  const search = playerProcedure
    .route({
      method: 'GET',
      path: '/players/search',
      operationId: 'player.search',
      summary: 'Find players',
      description: 'Up to 20 players by name, old name or id, best match first.',
      tags,
    })
    .input(playerSearchInputSchema)
    .output(playerSearchAnswerSchema)
    .handler(async ({ input }) => {
      const found = (await others.searchPlayers(input.query)).slice(0, MAX_FOUND_PLAYERS)
      const matchedAliasById = new Map(found.map(({ brawlhallaId, matchedAlias }) => [brawlhallaId, matchedAlias]))
      const typedId = brawlhallaIdFrom(input.query)

      // the search only knows players with a name, we may know this one by id
      const foundIds = [...matchedAliasById.keys()]
      const { season, players } = await readPlayers(typedId === null ? foundIds : [typedId, ...foundIds])

      return {
        season,
        players: players.slice(0, MAX_FOUND_PLAYERS).map((player) => ({
          ...player,
          matchedName: matchedOtherName(player.otherNames, matchedAliasById.get(player.brawlhallaId) ?? null),
        })),
      }
    })

  const history = playerProcedure
    .route({
      method: 'GET',
      path: '/players/{id}/history',
      operationId: 'player.history',
      summary: 'Get the rating history',
      description: 'One season of rating changes on every ladder they played, and when they played 1v1.',
      tags,
    })
    .errors({ PLAYER_NOT_FOUND: playerNotFound })
    .input(playerHistoryInputSchema)
    .output(playerHistorySchema)
    .handler(async ({ input, errors }) => {
      const { id, season, since, mode } = input

      const seen = await standings.historyOf({
        brawlhallaId: id,
        season,
        since: since === undefined ? undefined : new Date(since),
        mode,
      })

      if (seen.ladders.length === 0 && !(await isKnown(id))) {
        throw errors.PLAYER_NOT_FOUND()
      }

      return mapPlayerHistory(seen)
    })

  const ladder = playerProcedure
    .route({
      method: 'GET',
      path: '/ladders/{mode}',
      operationId: 'player.ladder',
      summary: 'Get a ladder',
      description: 'How many players stand at each rating this season, and how high up the ladder that is.',
      tags,
    })
    .input(ladderInputSchema)
    .output(ladderAnswerSchema)
    .handler(async ({ input }) => {
      const { ladders, ...counted } = await readLadder(input.mode)

      return {
        ...counted,
        ladders: ladders.filter(({ region }) => (input.region ? region === input.region : region !== everyRegion)),
      }
    })

  return { byId, byIds, search, history, ladder }
}
