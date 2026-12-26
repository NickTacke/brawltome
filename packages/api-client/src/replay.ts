import { BrawltomeApiError } from './errors'
import type { ReplayArt, ReplayData, ReplayMatch, ReplayParse, ReplayTimeline } from './types'

// why a replay can't be played back. patch-not-supported: from before patch 8.03, or too new for the parser yet, then
// try again after an update. parse-failed: the file couldn't be read. expired: the data was deleted, once its patch is
// gone or, for a custom room, 7 days after the upload. no-timeline: none was recorded, as in a custom room read by an
// older parser. no-art: BrawlTome draws only its own matches, which every ranked and unranked game is. art-failed:
// drawing the match failed
export type ReplayFailureReason =
  | 'patch-not-supported'
  | 'parse-failed'
  | 'expired'
  | 'no-timeline'
  | 'no-art'
  | 'art-failed'

export type ReplayArtFiles = { manifestUrl: string; baseUrl: string }

/** one answer for everything a replay viewer needs, in the order it arrives */
export type Replay =
  | { state: 'parsing'; id: string }
  | { state: 'drawing'; id: string; match: ReplayMatch }
  | { state: 'ready'; id: string; match: ReplayMatch; timeline: ReplayTimeline; art: ReplayArtFiles }
  | { state: 'failed'; id: string; reason: ReplayFailureReason; match: ReplayMatch | null }

export type ReplayState = Replay['state']

export type ReplayReads = {
  getParse(id: string): Promise<ReplayParse>
  getData(id: string): Promise<ReplayData>
  getTimeline(id: string): Promise<ReplayTimeline>
  getArt(id: string): Promise<ReplayArt>
}

// a done parse's match never changes, so a poll while its art is drawn costs one request
const keptMatches = 200

type KeptMatch = { match: ReplayMatch; hasTimeline: boolean }

export function createReplayReader(reads: ReplayReads): (id: string) => Promise<Replay> {
  const matches = new Map<string, KeptMatch>()
  const inFlight = new Map<string, Promise<Replay>>()

  async function matchOf(id: string): Promise<KeptMatch> {
    const kept = matches.get(id)

    // read again, so the replay read longest ago is the first to go
    if (kept) {
      matches.delete(id)
      matches.set(id, kept)

      return kept
    }

    const data = await reads.getData(id)
    const read = { match: data.match, hasTimeline: data.timeline !== null }

    matches.set(id, read)

    const oldest = matches.keys().next().value

    if (matches.size > keptMatches && oldest !== undefined) {
      matches.delete(oldest)
    }

    return read
  }

  async function readReplay(id: string): Promise<Replay> {
    const parse = await reads.getParse(id)

    switch (parse.status) {
      case 'queued':
        return { state: 'parsing', id }
      case 'expired':
        return { state: 'failed', id, reason: 'expired', match: null }
      case 'failed':
        return { state: 'failed', id, reason: parse.failure ?? 'parse-failed', match: null }
      case 'done':
        return readDone(id, parse)
    }
  }

  async function readDone(id: string, parse: ReplayParse): Promise<Replay> {
    const { match, hasTimeline } = await matchOf(id)
    // the parse has null art until somebody asks for it, and asking starts the drawing
    const art = parse.art ?? (await reads.getArt(id))

    if (art.state === 'queued' && !art.manifestUrl) {
      return { state: 'drawing', id, match }
    }

    // a failed or queued export keeps the manifest of the one before, which still draws the match
    if (art.manifestUrl && art.baseUrl) {
      return readTimeline(id, match, { manifestUrl: art.manifestUrl, baseUrl: art.baseUrl })
    }

    if (art.state === 'failed') {
      return { state: 'failed', id, reason: 'art-failed', match }
    }

    return { state: 'failed', id, reason: hasTimeline ? 'no-art' : 'no-timeline', match }
  }

  async function readTimeline(id: string, match: ReplayMatch, art: ReplayArtFiles): Promise<Replay> {
    try {
      const timeline = await reads.getTimeline(id)

      return { state: 'ready', id, match, timeline, art }
    } catch (error) {
      if (error instanceof BrawltomeApiError && error.code === 'NO_TIMELINE') {
        return { state: 'failed', id, reason: 'no-timeline', match }
      }

      throw error
    }
  }

  // two asks for one replay at once share one read
  return function getReplay(id: string): Promise<Replay> {
    const pending = inFlight.get(id)

    if (pending) {
      return pending
    }

    const read = readReplay(id).finally(() => inFlight.delete(id))

    inFlight.set(id, read)

    return read
  }
}
