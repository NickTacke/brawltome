import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Accounts, PrimaryPlayerVerificationAttempt } from '@brawltome/accounts'
import { primaryPlayerVerificationContract } from '@brawltome/accounts'
import type { AcceptOperationInput, AcceptOperationResult } from '@brawltome/queue'
import type { ActorAdmission } from '@brawltome/request-admission'
import type { Telemetry } from '@brawltome/telemetry'
import { Hono } from 'hono'
import { readClientIp } from '../client-ip'
import {
  buildStateCookie,
  buildSteamStateCookie,
  clearSessionCookies,
  clearStateCookie,
  clearSteamStateCookie,
  OAUTH_STATE_COOKIE,
  parseCookies,
  reissueSessionCookies,
  SESSION_COOKIE,
  SESSION_COOKIE_TTL_SEC,
  STEAM_STATE_COOKIE,
  sessionCookieDomain,
} from './cookies'
import { buildAuthorizeUrl, exchangeCode, fetchDiscordUser } from './discord'
import { buildSteamLoginUrl, verifySteamLogin } from './steam'

export interface AuthConfig {
  discordClientId: string
  discordClientSecret: string
  discordRedirectUri: string
  webOrigin: string
  steamReturnUrl: string
  steamRealm: string
}

export interface CreateAuthRoutesDeps {
  accounts: Accounts
  requestAdmission: ActorAdmission
  verificationOperations: {
    accept(input: AcceptOperationInput<{ value: string }>): Promise<AcceptOperationResult>
  }
  config: AuthConfig
  observeSourceCall?: <T>(domain: 'discord' | 'steam', work: () => Promise<T>) => Promise<T>
  logger?: Pick<Telemetry['logger'], 'error' | 'warn'>
}

function normalizeOrigin(value: string | undefined): string {
  return (value ?? '').trim().replace(/\/+$/, '').toLowerCase()
}

function stateMatches(expected: string | undefined, provided: string | undefined): boolean {
  if (!expected || !provided) {
    return false
  }

  const expectedBytes = Buffer.from(expected)
  const providedBytes = Buffer.from(provided)

  return expectedBytes.length === providedBytes.length && timingSafeEqual(expectedBytes, providedBytes)
}

export function createAuthRoutes(deps: CreateAuthRoutesDeps): Hono {
  const app = new Hono()
  const { accounts, requestAdmission, verificationOperations, config } = deps
  const observe = deps.observeSourceCall ?? ((_domain, work) => work())
  const logger = deps.logger ?? { error: () => undefined, warn: () => undefined }
  const expectedOrigin = normalizeOrigin(config.webOrigin)

  // the cookies to set for a visitor whose session cookie the api still accepts, or null to go through discord
  async function existingSessionCookies(cookieHeader: string | undefined): Promise<string[] | null> {
    const rawToken = parseCookies(cookieHeader)[SESSION_COOKIE]

    if (!rawToken) {
      return null
    }

    try {
      const authentication = await accounts.authenticate(rawToken)

      if (authentication.status === 'anonymous') {
        return null
      }

      const remainingSec = Math.floor((authentication.expiresAt.getTime() - Date.now()) / 1000)

      return reissueSessionCookies(rawToken, remainingSec, sessionCookieDomain)
    } catch (error) {
      logger.error('auth.discord_login.session_check_failed', error)

      return null
    }
  }

  app.get('/discord/login', async (c) => {
    const sessionCookies = await existingSessionCookies(c.req.header('cookie'))

    if (sessionCookies) {
      for (const cookie of sessionCookies) {
        c.header('Set-Cookie', cookie, { append: true })
      }

      return c.redirect(`${config.webOrigin}/account`)
    }

    const state = randomBytes(32).toString('base64url')

    c.header('Set-Cookie', buildStateCookie(state))

    return c.redirect(
      buildAuthorizeUrl({
        clientId: config.discordClientId,
        redirectUri: config.discordRedirectUri,
        state,
      }),
    )
  })

  app.get('/discord/callback', async (c) => {
    const cookies = parseCookies(c.req.header('cookie'))
    const expected = cookies[OAUTH_STATE_COOKIE]
    const provided = c.req.query('state')
    const code = c.req.query('code')

    const stateValid = stateMatches(expected, provided)

    if (!stateValid || !code) {
      c.header('Set-Cookie', clearStateCookie())

      return c.redirect(`${config.webOrigin}/account?error=state`)
    }

    c.header('Set-Cookie', clearStateCookie())

    let accessToken: string

    try {
      const exchange = await observe('discord', () =>
        exchangeCode({
          clientId: config.discordClientId,
          clientSecret: config.discordClientSecret,
          redirectUri: config.discordRedirectUri,
          code,
        }),
      )

      accessToken = exchange.accessToken
    } catch (error) {
      logger.error('auth.discord_token_exchange.failed', error)

      return c.redirect(`${config.webOrigin}/account?error=discord`)
    }

    let profile: Awaited<ReturnType<typeof fetchDiscordUser>>

    try {
      profile = await observe('discord', () => fetchDiscordUser(accessToken))
    } catch (error) {
      logger.error('auth.discord_user_fetch.failed', error)

      return c.redirect(`${config.webOrigin}/account?error=discord`)
    }

    try {
      const { sessionToken } = await accounts.signInWithDiscord({
        providerAccountId: profile.discordId,
        displayName: profile.username,
        avatarHash: profile.avatarHash,
      })

      // a stale host-only cookie from before the domain was set would otherwise sit beside the new session
      for (const cookie of reissueSessionCookies(sessionToken, SESSION_COOKIE_TTL_SEC, sessionCookieDomain)) {
        c.header('Set-Cookie', cookie, { append: true })
      }
    } catch (error) {
      logger.error('auth.discord_sign_in.failed', error)

      return c.redirect(`${config.webOrigin}/account?error=server`)
    }

    return c.redirect(`${config.webOrigin}/`)
  })

  app.post('/signout', async (c) => {
    const origin = normalizeOrigin(c.req.header('origin'))

    if (origin !== expectedOrigin) {
      logger.warn('auth.signout.rejected')

      return c.json({ error: 'csrf' }, 403)
    }

    const cookies = parseCookies(c.req.header('cookie'))
    const raw = cookies[SESSION_COOKIE]

    if (raw) {
      try {
        await accounts.signOut(raw)
      } catch (error) {
        logger.error('auth.signout.failed', error)

        return c.json({ error: 'signout_failed' }, 500)
      }
    }

    for (const cookie of clearSessionCookies(sessionCookieDomain)) {
      c.header('Set-Cookie', cookie, { append: true })
    }

    return c.body(null, 204)
  })

  app.get('/steam/link', (c) => {
    const cookies = parseCookies(c.req.header('cookie'))
    const rawToken = cookies[SESSION_COOKIE]

    if (!rawToken) {
      return c.redirect(`${config.webOrigin}/account?error=auth`)
    }

    const state = randomBytes(32).toString('base64url')

    c.header('Set-Cookie', buildSteamStateCookie(state))

    return c.redirect(
      buildSteamLoginUrl({
        returnUrl: `${config.steamReturnUrl}?state=${state}`,
        realm: config.steamRealm,
      }),
    )
  })

  app.get('/steam/callback', async (c) => {
    const cookies = parseCookies(c.req.header('cookie'))
    const rawToken = cookies[SESSION_COOKIE]

    if (!rawToken) {
      return c.redirect(`${config.webOrigin}/account?error=auth`)
    }

    const expectedState = cookies[STEAM_STATE_COOKIE]
    const providedState = c.req.query('state')
    const stateValid = stateMatches(expectedState, providedState)

    c.header('Set-Cookie', clearSteamStateCookie())

    if (!stateValid) {
      return c.redirect(`${config.webOrigin}/account?error=state`)
    }

    const openidParams: Record<string, string> = {}

    for (const [key, value] of Object.entries(c.req.query())) {
      if (key.startsWith('openid.') && typeof value === 'string') {
        openidParams[key] = value
      }
    }

    let steamId: string | null

    try {
      steamId = await observe('steam', () =>
        verifySteamLogin(openidParams, `${config.steamReturnUrl}?state=${providedState}`),
      )
    } catch (error) {
      logger.error('auth.steam_verification.failed', error)

      return c.redirect(`${config.webOrigin}/account?error=steam`)
    }

    if (!steamId) {
      return c.redirect(`${config.webOrigin}/account?error=steam`)
    }

    const authentication = await accounts.authenticate(rawToken)

    if (authentication.status === 'anonymous') {
      return c.redirect(`${config.webOrigin}/account?error=auth`)
    }

    const responseNonce = openidParams['openid.response_nonce']

    if (!responseNonce) {
      return c.redirect(`${config.webOrigin}/account?error=steam`)
    }

    const idempotencyKey = createHash('sha256').update(responseNonce).digest('hex')
    const clientIp = readClientIp(c.req.raw.headers)

    const admissionKey = createHash('sha256')
      .update(`${authentication.account.id}:${clientIp}:${idempotencyKey}`)
      .digest('hex')

    const admission = await requestAdmission.admitActor(
      { kind: 'authenticated', accountId: authentication.account.id, ip: clientIp },
      `primary-player:${admissionKey}`,
    )

    if (admission.outcome === 'rate-limited') {
      return c.redirect(`${config.webOrigin}/account?error=rate_limited`)
    }

    let attempt: PrimaryPlayerVerificationAttempt

    try {
      attempt = await accounts.beginPrimaryPlayerVerification({
        accountId: authentication.account.id,
        steamId,
        idempotencyKey,
      })
    } catch (error) {
      logger.error('auth.primary_player_verification.failed', error)

      return c.redirect(`${config.webOrigin}/account?error=server`)
    }

    if (attempt.status === 'pending') {
      const operation = await verificationOperations.accept({
        job: primaryPlayerVerificationContract,
        dedupeKey: `primary-player:${attempt.id}`,
        operationKey: `primary-player:${attempt.id}`,
        workClass: 'interactive',
        payload: { value: attempt.id },
        provenance: { source: 'steam-openid', requestedBy: authentication.account.id },
        maxAttempts: 3,
      })

      if (operation.outcome === 'already-active') {
        return c.redirect(`${config.webOrigin}/account`)
      }
    }

    return c.redirect(`${config.webOrigin}/account`)
  })

  return app
}
