import {
  apiStatusSchema,
  clanRefreshResponseSchema,
  discordClanRefreshInputSchema,
  discordPlayerRefreshInputSchema,
  playerRefreshResponseSchema,
} from '@brawltome/contracts'
import type { ClanRefreshContext } from '../clan-refresh-request'
import { requestClanRefresh } from '../clan-refresh-request'
import type { PlayerRefreshContext } from '../player-refresh-request'
import { requestPlayerRefresh } from '../player-refresh-request'
import type { OrpcContext } from './context'
import { discordBotApiProcedure } from './context'

type CallerFields = 'telemetry' | 'clientIp' | 'account' | 'refreshTrust'

export type DiscordBotDependencies = Omit<PlayerRefreshContext & ClanRefreshContext, CallerFields> & {
  now?: () => number
}

// a refresh for a Discord user is charged to that user, so the visitor's account, trust and challenge are never read
function discordCaller(context: OrpcContext): Pick<PlayerRefreshContext, CallerFields> {
  return {
    telemetry: context.telemetry,
    clientIp: context.clientIp,
    account: null,
    refreshTrust: { trusted: false, grant: () => undefined },
  }
}

// the bot names the Discord user it acts for, so these need its own secret beside the internal one
export function createDiscordBotProcedures(dependencies: DiscordBotDependencies) {
  const { now = Date.now } = dependencies

  const ready = discordBotApiProcedure
    .route({
      method: 'GET',
      path: '/discord/ready',
      operationId: 'discord.ready',
      summary: 'Check that the API accepts the Discord bot',
      tags: ['discord'],
    })
    .output(apiStatusSchema)
    .handler(() => ({ status: 'ready' as const }))

  const refreshPlayer = discordBotApiProcedure
    .route({
      method: 'POST',
      path: '/discord/players/{id}/refresh',
      operationId: 'discord.refreshPlayer',
      summary: 'Refresh a stale player for a Discord user',
      tags: ['discord'],
    })
    .input(discordPlayerRefreshInputSchema)
    .output(playerRefreshResponseSchema)
    .handler(({ context, input }) =>
      requestPlayerRefresh(
        { ...dependencies, ...discordCaller(context) },
        { id: input.id },
        input.discordUserId,
        now(),
      ),
    )

  const refreshClan = discordBotApiProcedure
    .route({
      method: 'POST',
      path: '/discord/clans/{id}/refresh',
      operationId: 'discord.refreshClan',
      summary: 'Refresh a stale clan for a Discord user',
      tags: ['discord'],
    })
    .input(discordClanRefreshInputSchema)
    .output(clanRefreshResponseSchema)
    .handler(({ context, input }) =>
      requestClanRefresh({ ...dependencies, ...discordCaller(context) }, { id: input.id }, input.discordUserId, now()),
    )

  return { ready, refreshPlayer, refreshClan }
}
