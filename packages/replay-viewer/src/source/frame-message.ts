import type { ReplayAnswer, ReplayFailureReason, ReplayMatchInput } from './replay-answer'
import type { ReplaySource } from './use-replay-source'
import type { Wait } from './wait'

// what the viewer's frame shows before a replay can play: a line of copy, the players when they're known, and a way
// to ask again where asking again can help
export type FrameMessage = {
  copy: string
  match: ReplayMatchInput | null
  canRetry: boolean
  // the replay is on its way and may be there the next moment, so the line holds back for one that is
  isPassing?: boolean
}

// no promise of how long: the drawing is quick, the line before it is as long as the moment is busy
const drawingCopy: Record<Wait, string> = {
  short: 'Drawing the match',
  long: 'Drawing the match. Busy right now.',
  'very-long': 'Still in line to be drawn',
}

const failureCopy: Record<ReplayFailureReason, string> = {
  'patch-not-supported': "This patch isn't supported yet.",
  'parse-failed': "Couldn't read this replay.",
  expired: 'This replay expired. Upload it again.',
  'no-timeline': "Custom games can't be played back.",
  'no-art': 'Only ranked games can be played back.',
  'art-failed': "Couldn't draw this match.",
}

function waitingMessage(answer: ReplayAnswer, wait: Wait, canRetryFailed: boolean): FrameMessage | null {
  switch (answer.state) {
    case 'parsing':
      return { copy: 'Reading replay', match: answer.match ?? null, canRetry: false, isPassing: true }
    case 'drawing':
      return { copy: drawingCopy[wait], match: answer.match, canRetry: false }
    case 'failed':
      return { copy: failureCopy[answer.reason], match: answer.match, canRetry: canRetryFailed }
    case 'ready':
      return null
  }
}

function matchOf(answer: ReplayAnswer): ReplayMatchInput | null {
  return answer.match ?? null
}

// frameMessageOf is the message for a source that has no replay to play, or null for one that is ready. a page that
// can get a failed replay again says so with canRetryFailed
export function frameMessageOf(source: ReplaySource, wait: Wait, canRetryFailed = false): FrameMessage | null {
  switch (source.status) {
    case 'loading':
      return { copy: 'Loading replay', match: null, canRetry: false, isPassing: true }
    case 'answered':
      return waitingMessage(source.answer, wait, canRetryFailed)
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
