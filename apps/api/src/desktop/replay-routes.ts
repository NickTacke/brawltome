import { desktopReplayQuerySchema } from '@brawltome/contracts'
import { MAX_REPLAY_BYTES } from '@brawltome/replays'
import type { Context, MiddlewareHandler } from 'hono'
import { Hono } from 'hono'
import { z } from 'zod'
import { answerUnavailable } from './answer-unavailable'
import type { DesktopReplays } from './desktop-replays'
import { answerRateLimited, limitByAddress } from './limit-requests'
import { observeRequest } from './observe-request'
import { answerInvalidRequest, limitBody } from './request-body'
import type { SignedInEnvironment } from './require-desktop-token'
import { limitByToken, requireDesktopToken } from './require-desktop-token'
import type { DesktopEnvironment } from './require-desktop-version'
import { requireDesktopVersion } from './require-desktop-version'
import type { DesktopSignInRouteDependencies } from './sign-in-routes'

export type DesktopReplayRouteDependencies = Pick<
  DesktopSignInRouteDependencies,
  'minimumVersion' | 'desktopSignIn' | 'canUpload' | 'tokenLimiter' | 'tokenAddressLimiter' | 'telemetry'
> & {
  // null without a place to keep replays
  replays: DesktopReplays | null
}

// the app sends one file at a time, and files are held in memory while they are read and stored
function allowOneUploadPerAccount(): MiddlewareHandler<SignedInEnvironment> {
  const uploadingAccountIds = new Set<string>()

  return async (context, next) => {
    const { accountId } = context.get('desktopAccount')

    if (uploadingAccountIds.has(accountId)) {
      return answerRateLimited(context)
    }

    uploadingAccountIds.add(accountId)

    try {
      await next()
    } finally {
      uploadingAccountIds.delete(accountId)
    }
  }
}

// null when the connection broke on the way, which is no error of the server
function readFileBody(context: Context): Promise<ArrayBuffer | null> {
  return context.req.arrayBuffer().catch(() => null)
}

async function answerUpload(dependencies: DesktopReplayRouteDependencies, context: Context<SignedInEnvironment>) {
  const { replays, telemetry } = dependencies
  const { accountId } = context.get('desktopAccount')

  if (!replays || !dependencies.canUpload(accountId)) {
    return context.json({ error: 'uploads_closed' }, 403)
  }

  const query = desktopReplayQuerySchema.safeParse(context.req.query())

  if (!query.success) {
    return answerInvalidRequest(context)
  }

  const { fileName, lastModifiedMs } = query.data
  const bytes = await readFileBody(context)

  if (!bytes) {
    return answerInvalidRequest(context)
  }

  const file = new File([bytes], fileName)
  const replay = await replays.upload({ accountId, file, lastModifiedMs })

  telemetry.logger.info('desktop.replay.received', {
    version: context.get('desktopVersion'),
    status: replay.status,
    rejection: replay.rejection,
  })

  return context.json(replay)
}

async function answerReplay(dependencies: DesktopReplayRouteDependencies, context: Context<SignedInEnvironment>) {
  const { accountId } = context.get('desktopAccount')
  const uploadId = z.uuid().safeParse(context.req.param('uploadId'))
  const replay = uploadId.success ? await dependencies.replays?.read(accountId, uploadId.data) : null

  if (!replay) {
    return context.json({ error: 'not_found' }, 404)
  }

  return context.json(replay)
}

export function createDesktopReplayRoutes(dependencies: DesktopReplayRouteDependencies): Hono<DesktopEnvironment> {
  const { telemetry } = dependencies
  const routes = new Hono<DesktopEnvironment>()

  const isSupportedVersion = requireDesktopVersion(dependencies.minimumVersion)
  const isWithinAddressLimit = limitByAddress(dependencies.tokenAddressLimiter)
  const isSignedIn = requireDesktopToken(dependencies.desktopSignIn)
  const isWithinTokenLimit = limitByToken(dependencies.tokenLimiter)

  // the app keeps a file and sends it again after this
  routes.onError((error, context) => {
    telemetry.logger.error('desktop.replay.failed', error)

    return answerUnavailable(context)
  })

  routes.post(
    '/replays',
    observeRequest(telemetry, 'replay'),
    isSupportedVersion,
    isWithinAddressLimit,
    isSignedIn,
    isWithinTokenLimit,
    allowOneUploadPerAccount(),
    limitBody(MAX_REPLAY_BYTES),
    (context) => answerUpload(dependencies, context),
  )

  routes.get(
    '/replays/:uploadId',
    observeRequest(telemetry, 'replay_status'),
    isSupportedVersion,
    isWithinAddressLimit,
    isSignedIn,
    isWithinTokenLimit,
    (context) => answerReplay(dependencies, context),
  )

  return routes
}
