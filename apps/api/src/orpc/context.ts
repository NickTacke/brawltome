import type { RequestContext } from '@brawltome/foundation'
import { internalSecuritySchemeName } from '@brawltome/foundation'
import type { Telemetry } from '@brawltome/telemetry'
import { ORPCError, os } from '@orpc/server'
import { internalSecretValid } from '../auth/internal-secret'
import { isBotUserAgent } from '../bot-user-agent'
import { readClientIp } from '../client-ip'

// module procedures only see foundation's RequestContext, so a field a module needs goes there; these extra fields
// are for the API's own procedures
export interface OrpcContext extends RequestContext {
  telemetry: Telemetry
  clientIp: string
  // the visitor's when the site calls for one
  userAgent: string
  isBot: boolean
  // an internal caller that also sent the Discord bot's own secret
  isDiscordBot: boolean
}

export type OrpcContextOptions = {
  telemetry: Telemetry
  // the INTERNAL_API_SECRET the site and the bot send; without one, no caller counts as internal
  internalSecret: string | undefined
  // the DISCORD_INTERNAL_API_SECRET only the bot sends; without one, no caller counts as the bot
  discordInternalSecret?: string | undefined
}

export const discordSecuritySchemeName = 'discordInternalSecret'

export function createOrpcContext(request: Request, options: OrpcContextOptions): OrpcContext {
  const providedSecret = request.headers.get('x-internal-secret') ?? undefined
  const isInternalCaller = internalSecretValid(providedSecret, options.internalSecret)
  const providedDiscordSecret = request.headers.get('x-discord-internal-secret') ?? undefined
  const isDiscordBot = isInternalCaller && internalSecretValid(providedDiscordSecret, options.discordInternalSecret)
  // the site calls for its visitors, so it names their user agent; anyone else is judged by their own
  const visitorUserAgent = isInternalCaller ? request.headers.get('x-visitor-user-agent') : null
  const userAgent = visitorUserAgent ?? request.headers.get('user-agent') ?? ''
  // the site reads the visitor's session cookie and forwards it here; accounts checks it on every call
  const visitorSessionToken = isInternalCaller ? request.headers.get('x-visitor-session') : null

  const context: OrpcContext = {
    telemetry: options.telemetry,
    clientIp: readClientIp(request.headers),
    userAgent,
    isBot: isBotUserAgent(userAgent),
    isInternalCaller,
    hasWrongInternalSecret: providedSecret !== undefined && !isInternalCaller,
    isDiscordBot,
  }

  if (visitorSessionToken) {
    context.visitorSessionToken = visitorSessionToken
  }

  // a client's key, which api-keys checks for the endpoints that take one
  const apiKey = readBearerToken(request.headers.get('authorization'))

  if (apiKey) {
    context.apiKey = apiKey
  }

  const acceptEncoding = request.headers.get('accept-encoding')

  if (acceptEncoding !== null) {
    context.acceptEncoding = acceptEncoding
  }

  return context
}

function readBearerToken(authorization: string | null): string | null {
  const match = authorization?.match(/^Bearer (\S+)$/)

  return match?.[1] ?? null
}

export const procedure = os.$context<OrpcContext>()

export const internalApiProcedure = procedure
  .$route({
    spec: (operation) => ({ ...operation, security: [{ [internalSecuritySchemeName]: [] }] }),
  })
  .use(({ context, next }) => {
    if (!context.isInternalCaller) {
      throw new ORPCError('FORBIDDEN')
    }

    return next()
  })

// both secrets in one requirement: the caller must send them together
export const discordBotApiProcedure = procedure
  .$route({
    spec: (operation) => ({
      ...operation,
      security: [{ [internalSecuritySchemeName]: [], [discordSecuritySchemeName]: [] }],
    }),
  })
  .use(({ context, next }) => {
    if (!context.isDiscordBot) {
      throw new ORPCError('FORBIDDEN')
    }

    return next()
  })
