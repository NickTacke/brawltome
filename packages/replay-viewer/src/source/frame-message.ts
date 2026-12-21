import type { ReplayAnswer, ReplayFailureReason, ReplayMatchInput } from './replay-answer'
import type { ReplaySource } from './use-replay-source'

// what the viewer's frame shows before a replay can play: a line of copy, the players when they're known, and a way
// to ask again where asking again can help
export type FrameMessage = { copy: string; match: ReplayMatchInput | null; canRetry: boolean }

// drawing takes about a minute; past two the worker is busy
const busyAfterMs = 2 * 60_000

const failureCopy: Record<ReplayFailureReason, string> = {
  'patch-not-supported': "This patch isn't supported yet.",
  'parse-failed': "Couldn't read this replay.",
  expired: 'This replay expired. Upload it again.',
  'no-timeline': "Custom games can't be played back.",
  'no-art': 'Only ranked games can be played back.',
  'art-failed': "Couldn't draw this match.",
}

function waitingMessage(answer: ReplayAnswer, waitedMs: number): FrameMessage | null {
  switch (answer.state) {
    case 'parsing':
      return { copy: 'Reading replay', match: null, canRetry: false }
    case 'drawing': {
      const copy = waitedMs < busyAfterMs ? 'Drawing the match. About a minute.' : 'Still drawing. Busy right now.'

      return { copy, match: answer.match, canRetry: false }
    }

    case 'failed':
      return { copy: failureCopy[answer.reason], match: answer.match, canRetry: false }
    case 'ready':
      return null
  }
}

function matchOf(answer: ReplayAnswer): ReplayMatchInput | null {
  return answer.state === 'parsing' ? null : answer.match
}

// frameMessageOf is the message for a source, or null once the replay is ready to play
export function frameMessageOf(source: ReplaySource): FrameMessage | null {
  switch (source.status) {
    case 'loading':
      return { copy: '', match: null, canRetry: false }
    case 'answered':
      return waitingMessage(source.answer, source.waitedMs)
    case 'gave-up': {
      const copy =
        source.answer.state === 'parsing' ? 'Still reading. Try again later.' : 'Still drawing. Try again later.'

      return { copy, match: matchOf(source.answer), canRetry: true }
    }

    case 'not-found':
      return { copy: 'Replay not found.', match: null, canRetry: false }
    case 'unreachable':
      return { copy: "Couldn't load this replay.", match: null, canRetry: true }
  }
}

// whether the replay is still on its way, so the bar can show how long it will run; a failed one never plays
export function isOnItsWay(source: ReplaySource): boolean {
  if (source.status === 'loading') {
    return true
  }

  return source.status === 'answered' && source.answer.state !== 'failed'
}
