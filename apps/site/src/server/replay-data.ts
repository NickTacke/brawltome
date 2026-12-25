import '@tanstack/react-start/server-only'
import type { MatchDetailContract, MyReplaysContract, ReplayUploadResultContract } from '@brawltome/contracts'
import { matchDetailSchema, matchIdSchema, myReplaysSchema, replayUploadResultSchema } from '@brawltome/contracts'
import type { ReplayBatch } from '../components/matches/upload/replay-form'
import type { AccountWriteRequest } from './account-writes'
import { ApiAnswerError, postApiForm, readApi, readApiFile } from './api'
import { logFailure, siteTelemetry } from './telemetry'

export type UploadAnswer =
  | { kind: 'uploaded'; outcomes: ReplayUploadResultContract['outcomes'] }
  | { kind: 'signedOut' }
  | { kind: 'notVerified' }
  | { kind: 'failed' }

// files are about 25 KB; a whole batch still goes in one request well within this
const uploadTimeoutMs = 30_000

export async function uploadForVisitor(batch: ReplayBatch, request: AccountWriteRequest): Promise<UploadAnswer> {
  if (!request.isSameOrigin) {
    siteTelemetry.logger.error('site.replays.upload_refused')

    return { kind: 'failed' }
  }

  if (!request.session.token) {
    return { kind: 'signedOut' }
  }

  try {
    const result = await postApiForm('/me/replays', apiFormOf(batch), replayUploadResultSchema, 'upload replays', {
      headers: { 'x-visitor-session': request.session.token },
      timeoutMs: uploadTimeoutMs,
    })

    return { kind: 'uploaded', outcomes: result.outcomes }
  } catch (error) {
    if (error instanceof ApiAnswerError && error.status === 403) {
      return { kind: 'notVerified' }
    }

    if (error instanceof ApiAnswerError && error.status === 401) {
      return { kind: 'signedOut' }
    }

    logFailure('site.replays.upload_failed', error)

    return { kind: 'failed' }
  }
}

// the api reads both as arrays; oRPC spells array entries in form data with brackets
function apiFormOf({ files, lastModifiedMs = [] }: ReplayBatch): FormData {
  const form = new FormData()

  for (const [index, file] of files.entries()) {
    form.append(`files[${index}]`, file, file.name)
  }

  for (const [index, timeMs] of lastModifiedMs.entries()) {
    form.append(`lastModifiedMs[${index}]`, String(timeMs))
  }

  return form
}

export function loadMyReplays(sessionToken: string): Promise<MyReplaysContract> {
  return readApi('/me/replays', myReplaysSchema, 'load your replays', {
    headers: { 'x-visitor-session': sessionToken },
  })
}

function visitorHeaders(sessionToken: string | undefined) {
  return sessionToken ? { headers: { 'x-visitor-session': sessionToken } } : {}
}

// null also while the visitor may not see replays yet. thrown messages reach the page's html, so the detail only goes to
// the server log
export async function loadMatch(matchId: string, sessionToken?: string): Promise<MatchDetailContract | null> {
  if (!matchIdSchema.safeParse(matchId).success) {
    return null
  }

  try {
    const path = `/matches/${encodeURIComponent(matchId)}`

    return await readApi(path, matchDetailSchema, `load match ${matchId}`, visitorHeaders(sessionToken))
  } catch (error) {
    if (error instanceof ApiAnswerError && (error.status === 404 || error.status === 400)) {
      return null
    }

    logFailure('site.match.load_failed', error)

    throw new Error(`load match ${matchId}: the match could not be read`)
  }
}

// 410 once its patch is no longer kept, 404 for no such match
export async function serveReplayFile(matchId: string, sessionToken?: string): Promise<Response> {
  try {
    const path = `/matches/${encodeURIComponent(matchId)}/replay`
    const answer = await readApiFile(path, `download replay ${matchId}`, visitorHeaders(sessionToken))

    return new Response(answer.body, {
      headers: {
        'content-type': 'application/octet-stream',
        'content-disposition': answer.headers.get('content-disposition') ?? 'attachment; filename="match.replay"',
        'cache-control': 'private, max-age=3600',
      },
    })
  } catch (error) {
    if (error instanceof ApiAnswerError && error.status === 410) {
      return new Response('This replay is no longer kept.', { status: 410 })
    }

    if (error instanceof ApiAnswerError && (error.status === 404 || error.status === 400)) {
      return new Response('No such match.', { status: 404 })
    }

    logFailure('site.replays.replay_file_failed', error)

    return new Response('The replay could not be loaded.', { status: 502 })
  }
}

// the api tells the site whether replays are open to everyone; only then may a browser keep a timeline. a shared cache
// never may, since it would go on serving a match that was hidden meanwhile
function playbackCacheControl(answer: Response): string {
  const isOpen = answer.headers.get('x-replays-open') === 'true'

  return isOpen ? 'private, max-age=31536000, immutable' : 'private, no-store'
}

// the trimmed timeline the site's own stage plays
export function servePlaybackTimeline(
  matchId: string,
  build: string,
  version: string,
  sessionToken?: string,
): Promise<Response> {
  return serveTimelineFile({ matchId, kind: 'playback', build, version }, sessionToken)
}

// the full timeline in the replay api's shape, which the replay viewer plays
export function serveMatchTimeline(
  matchId: string,
  build: string,
  version: string,
  sessionToken?: string,
): Promise<Response> {
  return serveTimelineFile({ matchId, kind: 'timeline', build, version }, sessionToken)
}

type TimelineFile = { matchId: string; kind: 'playback' | 'timeline'; build: string; version: string }

const failureEvents = {
  playback: 'site.replays.playback_timeline_failed',
  timeline: 'site.replays.match_timeline_failed',
} as const

// the api's gzip bytes pass through for the browser to unpack; the version is in the address, so a cached answer
// never goes stale
async function serveTimelineFile(file: TimelineFile, sessionToken: string | undefined): Promise<Response> {
  const { matchId, kind, build, version } = file

  try {
    const path = `/matches/${encodeURIComponent(matchId)}/${kind}/${encodeURIComponent(build)}/${encodeURIComponent(version)}`
    const answer = await readApiFile(path, `load ${kind} of match ${matchId}`, visitorHeaders(sessionToken))

    return new Response(answer.body, {
      headers: {
        'content-type': 'application/json',
        'content-encoding': 'gzip',
        'x-content-type-options': 'nosniff',
        'cache-control': playbackCacheControl(answer),
      },
    })
  } catch (error) {
    if (error instanceof ApiAnswerError && (error.status === 404 || error.status === 400)) {
      return new Response('No such timeline.', { status: 404 })
    }

    logFailure(failureEvents[kind], error)

    return new Response('The timeline could not be loaded.', { status: 502 })
  }
}
