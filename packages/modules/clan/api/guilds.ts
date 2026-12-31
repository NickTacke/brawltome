import type { ApiKeysRuntime } from '@brawltome/api-keys'
import { createKeyedOrInternalProcedure } from '@brawltome/api-keys'
import {
  guildAnswerSchema,
  guildInputSchema,
  guildsAnswerSchema,
  guildsInputSchema,
  maxGuildsPerPage,
} from '@brawltome/contracts'
import { getClanProfile } from '../db/get-clan-profile'
import { readClanBoardPage, readClanOnBoards } from '../db/read-clan-board'
import { inputRules } from './input-rules'
import { mapGuild, mapGuildDetail } from './map-guild'

const tags = ['guilds']

const guildNotFound = { status: 404, message: 'We never saw a guild with this id' }

// what the docs describe. it only reads what we store: no call goes to brawlhalla, and no guild is refreshed
export function createGuildProcedures(runtime: ApiKeysRuntime) {
  const { database } = runtime
  const procedure = createKeyedOrInternalProcedure(runtime, inputRules)

  const guild = procedure
    .route({
      method: 'GET',
      path: '/guilds/{id}',
      operationId: 'clan.guild',
      summary: 'Get a guild',
      description: 'One guild with its points, its places and all its members.',
      tags,
    })
    .errors({ GUILD_NOT_FOUND: guildNotFound })
    .input(guildInputSchema)
    .output(guildAnswerSchema)
    .handler(async ({ input, errors }) => {
      const [onBoards, profile] = await Promise.all([
        readClanOnBoards(database, input.id, new Date()),
        getClanProfile(database, input.id),
      ])

      if (!onBoards || !profile) {
        throw errors.GUILD_NOT_FOUND()
      }

      return { guild: mapGuildDetail(onBoards.row, onBoards.places, profile) }
    })

  const guilds = procedure
    .route({
      method: 'GET',
      path: '/guilds',
      operationId: 'clan.guilds',
      summary: 'List the best guilds',
      description: 'Every guild in the order you ask for, up to 100 at a time.',
      tags,
    })
    .input(guildsInputSchema)
    .output(guildsAnswerSchema)
    .handler(async ({ input: { order = 'lastWeek', page = 1, perPage = maxGuildsPerPage } }) => {
      const now = new Date()
      const { totalRows, rows } = await readClanBoardPage(database, { order, page, pageSize: perPage, now })

      return {
        order,
        guilds: totalRows,
        page,
        pages: Math.ceil(totalRows / perPage),
        standings: rows.map((row) => ({ place: row.place, guild: mapGuild(row) })),
      }
    })

  return { guild, guilds }
}
