import {
  apiStatusSchema,
  clanProfileSchema,
  clanRefreshResponseSchema,
  discoverySearchOutputSchema,
  nullablePlayerCareerProfileSchema,
  nullablePlayerRankedProfileSchema,
  playerAnswerSchema,
  playerRefreshResponseSchema,
} from '@brawltome/contracts'
import type { TelemetryFetch } from '@brawltome/telemetry'
import { telemetryFetch } from '@brawltome/telemetry'
import type { ZodType } from 'zod'
import { discordTelemetry } from './telemetry'

type CallOptions = { signal?: AbortSignal }

export type NamedPlayer = { brawlhallaId: number; name: string }

type ApiSettings = {
  apiUrl: string
  internalSecret: string
  discordInternalSecret: string
  fetcher: TelemetryFetch
}

export class ApiAnswerError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

export function createApiClient(settings: ApiSettings) {
  async function call<T>(
    path: string,
    schema: ZodType<T>,
    description: string,
    { signal, body }: CallOptions & { body?: unknown },
  ): Promise<T> {
    const headers = new Headers({
      'x-internal-secret': settings.internalSecret,
      'x-discord-internal-secret': settings.discordInternalSecret,
    })

    // redirect is refused because fetch would resend the secrets to wherever it points
    const init: RequestInit = { method: 'GET', headers, signal, redirect: 'error' }

    if (body !== undefined) {
      init.method = 'POST'
      init.body = JSON.stringify(body)
      headers.set('content-type', 'application/json')
    }

    const url = `${settings.apiUrl}/v1${path}`

    const response = await telemetryFetch(discordTelemetry, 'api', settings.fetcher, url, init, {
      propagateContext: true,
    })

    if (!response.ok) {
      throw new ApiAnswerError(`${description}: api answered ${response.status}`, response.status)
    }

    const answer: unknown = await response.json()
    const parsedAnswer = schema.safeParse(answer)

    if (!parsedAnswer.success) {
      throw new Error(`${description}: api answered an unexpected shape`)
    }

    return parsedAnswer.data
  }

  // null for a player we never saw or only know by id
  async function readNamedPlayer(id: number, options: CallOptions): Promise<NamedPlayer | null> {
    try {
      const { player } = await call(`/players/${id}`, playerAnswerSchema, `load player ${id}`, options)

      return player.name === null ? null : { brawlhallaId: player.brawlhallaId, name: player.name }
    } catch (error) {
      if (error instanceof ApiAnswerError && error.status === 404) {
        return null
      }

      throw error
    }
  }

  return {
    discord: {
      ready: (options: CallOptions = {}) => call('/discord/ready', apiStatusSchema, 'check api access', options),
      refreshPlayer: ({ id, discordUserId }: { id: number; discordUserId: string }, options: CallOptions = {}) =>
        call(`/discord/players/${id}/refresh`, playerRefreshResponseSchema, `refresh player ${id}`, {
          ...options,
          body: { discordUserId },
        }),
      refreshClan: ({ id, discordUserId }: { id: number; discordUserId: string }, options: CallOptions = {}) =>
        call(`/discord/clans/${id}/refresh`, clanRefreshResponseSchema, `refresh clan ${id}`, {
          ...options,
          body: { discordUserId },
        }),
    },
    discovery: {
      search: ({ query }: { query: string }, options: CallOptions = {}) =>
        call(`/search?query=${encodeURIComponent(query)}`, discoverySearchOutputSchema, 'search', options),
    },
    player: {
      nameById: ({ id }: { id: number }, options: CallOptions = {}) => readNamedPlayer(id, options),
      rankedById: ({ id }: { id: number }, options: CallOptions = {}) =>
        call(
          `/players/${id}/ranked`,
          nullablePlayerRankedProfileSchema,
          `load ranked profile of player ${id}`,
          options,
        ),
      careerById: ({ id }: { id: number }, options: CallOptions = {}) =>
        call(`/players/${id}/career`, nullablePlayerCareerProfileSchema, `load career of player ${id}`, options),
    },
    clan: {
      byId: ({ id }: { id: number }, options: CallOptions = {}) =>
        call(`/clans/${id}`, clanProfileSchema.nullable(), `load clan ${id}`, options),
    },
  }
}

export type ApiClient = ReturnType<typeof createApiClient>

export const api = createApiClient({
  apiUrl: process.env.API_URL ?? 'http://localhost:3000',
  internalSecret: process.env.INTERNAL_API_SECRET ?? '',
  discordInternalSecret: process.env.DISCORD_INTERNAL_API_SECRET ?? '',
  fetcher: fetch,
})
