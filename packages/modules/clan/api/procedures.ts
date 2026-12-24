import type { ApiKeysRuntime } from '@brawltome/api-keys'
import {
  clanByIdInputSchema,
  clanProfileSchema,
  foundGuildsSchema,
  guildFindInputSchema,
  playerClanMembershipSchema,
  playerReferenceByIdInputSchema,
} from '@brawltome/contracts'
import { internalProcedure } from '@brawltome/foundation'
import { findGuilds } from './find-guilds'
import { createGuildProcedures } from './guilds'
import { readClanProfile } from './read-clan-profile'
import { readPlayerClanMembership } from './read-player-clan-membership'

export function createClanProcedures(runtime: ApiKeysRuntime) {
  const { database } = runtime

  const byId = internalProcedure
    .route({ method: 'GET', path: '/clans/{id}', operationId: 'clan.byId', summary: 'Clan profile', tags: ['clan'] })
    .input(clanByIdInputSchema)
    .output(clanProfileSchema.nullable())
    .handler(({ input }) => readClanProfile(database, input.id))

  const membershipByPlayerId = internalProcedure
    .route({
      method: 'GET',
      path: '/players/{id}/clan',
      operationId: 'clan.membershipByPlayerId',
      summary: 'Clan of a player',
      tags: ['clan'],
    })
    .input(playerReferenceByIdInputSchema)
    .output(playerClanMembershipSchema.nullable())
    .handler(({ input }) => readPlayerClanMembership(database, input.id))

  const findOnBoard = internalProcedure
    .route({
      method: 'GET',
      path: '/clans/board/find',
      operationId: 'clan.findOnBoard',
      summary: 'Guilds on the leaderboard by name or place',
      tags: ['clan'],
    })
    .input(guildFindInputSchema)
    .output(foundGuildsSchema)
    .handler(({ input }) => findGuilds(database, input))

  return {
    ...createGuildProcedures(runtime),
    byId,
    membershipByPlayerId,
    findOnBoard,
  }
}
