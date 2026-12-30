import type { VisitLimiter } from '@brawltome/analytics'
import type { DesktopLinkPollContract, DesktopLinkStartContract, DesktopSessionContract } from '@brawltome/contracts'
import { desktopLinkInputSchema, desktopLinkTokenInputSchema } from '@brawltome/contracts'
import type { DesktopSignIn, LinkPoll } from '@brawltome/desktop-sign-in'
import { formatUserCode, LINK_LIFETIME_SECONDS } from '@brawltome/desktop-sign-in'
import type { Context } from 'hono'
import { Hono } from 'hono'
import { answerUnavailable } from './answer-unavailable'
import type { DesktopVersion } from './desktop-version'
import { limitByAddress } from './limit-requests'
import { linkPagePath } from './link-page'
import type { DesktopTelemetry } from './observe-request'
import { observeRequest } from './observe-request'
import { answerInvalidRequest, limitBody, readBody } from './request-body'
import type { SignedInEnvironment } from './require-desktop-token'
import { limitByToken, requireDesktopToken } from './require-desktop-token'
import type { DesktopEnvironment } from './require-desktop-version'
import { requireDesktopVersion } from './require-desktop-version'

const pollIntervalSeconds = 3

// for starting a link and asking after it together, which takes one app 20 a minute. several people sign in at once
// behind one address, as at a tournament
export const linkRequestsPerMinute = 120

export const tokenRequestsPerMinute = 60

// before a token is looked up, so made-up ones can't keep the database busy
export const tokenRequestsPerAddress = 600

const maxLinkBodyBytes = 1024

export type DesktopSignInRouteDependencies = {
  minimumVersion: DesktopVersion
  desktopSignIn: DesktopSignIn
  // where the approve page is
  siteOrigin: string
  canUpload(accountId: string): boolean
  linkLimiter: VisitLimiter
  tokenLimiter: VisitLimiter
  tokenAddressLimiter: VisitLimiter
  telemetry: DesktopTelemetry
}

function toPollContract(poll: LinkPoll): DesktopLinkPollContract {
  if (poll.status !== 'approved') {
    return { status: poll.status, token: null, account: null }
  }

  return { status: poll.status, token: poll.token, account: { name: poll.account.displayName } }
}

async function answerLink(dependencies: DesktopSignInRouteDependencies, context: Context<DesktopEnvironment>) {
  const input = await readBody(context, desktopLinkInputSchema)

  if (!input) {
    return answerInvalidRequest(context)
  }

  const { deviceSecret, userCode } = await dependencies.desktopSignIn.startLink(input)

  const start: DesktopLinkStartContract = {
    deviceSecret,
    userCode: formatUserCode(userCode),
    approveUrl: `${dependencies.siteOrigin}${linkPagePath(userCode)}`,
    intervalSeconds: pollIntervalSeconds,
    expiresInSeconds: LINK_LIFETIME_SECONDS,
  }

  dependencies.telemetry.logger.info('desktop.link.started', { version: context.get('desktopVersion') })
  context.header('cache-control', 'no-store')

  return context.json(start)
}

async function answerLinkToken(dependencies: DesktopSignInRouteDependencies, context: Context<DesktopEnvironment>) {
  const input = await readBody(context, desktopLinkTokenInputSchema)

  if (!input) {
    return answerInvalidRequest(context)
  }

  const poll = await dependencies.desktopSignIn.pollLink(input.deviceSecret)

  if (poll.status === 'approved') {
    dependencies.telemetry.logger.info('desktop.link.approved', { version: context.get('desktopVersion') })
  }

  context.header('cache-control', 'no-store')

  return context.json(toPollContract(poll))
}

function answerSession(dependencies: DesktopSignInRouteDependencies, context: Context<SignedInEnvironment>) {
  const { accountId, name } = context.get('desktopAccount')
  const session: DesktopSessionContract = { account: { name }, canUpload: dependencies.canUpload(accountId) }

  return context.json(session)
}

async function answerSignOut(dependencies: DesktopSignInRouteDependencies, context: Context<SignedInEnvironment>) {
  await dependencies.desktopSignIn.signOut(context.get('desktopAccount'))

  dependencies.telemetry.logger.info('desktop.session.signed_out', { version: context.get('desktopVersion') })

  return context.body(null, 204)
}

export function createDesktopSignInRoutes(dependencies: DesktopSignInRouteDependencies): Hono<DesktopEnvironment> {
  const { telemetry } = dependencies
  const routes = new Hono<DesktopEnvironment>()

  const isSupportedVersion = requireDesktopVersion(dependencies.minimumVersion)
  const isWithinLinkLimit = limitByAddress(dependencies.linkLimiter)
  const isSmall = limitBody(maxLinkBodyBytes)
  const isSignedIn = requireDesktopToken(dependencies.desktopSignIn)
  const isWithinAddressLimit = limitByAddress(dependencies.tokenAddressLimiter)
  const isWithinTokenLimit = limitByToken(dependencies.tokenLimiter)

  // a 401 makes the app forget its token, so a failed read must never look like one
  routes.onError((error, context) => {
    telemetry.logger.error('desktop.sign_in.failed', error)

    return answerUnavailable(context)
  })

  routes.post('/link', observeRequest(telemetry, 'link'), isSupportedVersion, isWithinLinkLimit, isSmall, (context) =>
    answerLink(dependencies, context),
  )

  routes.post(
    '/link/token',
    observeRequest(telemetry, 'link_token'),
    isSupportedVersion,
    isWithinLinkLimit,
    isSmall,
    (context) => answerLinkToken(dependencies, context),
  )

  routes.get(
    '/session',
    observeRequest(telemetry, 'session'),
    isSupportedVersion,
    isWithinAddressLimit,
    isSignedIn,
    isWithinTokenLimit,
    (context) => answerSession(dependencies, context),
  )

  routes.post(
    '/session/sign-out',
    observeRequest(telemetry, 'sign_out'),
    isSupportedVersion,
    isWithinAddressLimit,
    isSignedIn,
    isWithinTokenLimit,
    (context) => answerSignOut(dependencies, context),
  )

  return routes
}
