import type { ReplayTimelineInput } from '@brawltome/replay-core'
import type { ReplayAnswer, ReplayArtInput, ReplayMatchInput } from './replay-answer'
import type { ReplaySource } from './use-replay-source'
import type { Wait } from './wait'

// a replay whose timeline is known plays, with or without its art
export type Playable = {
  id: string
  match: ReplayMatchInput
  timeline: ReplayTimelineInput
  // null while the art is drawn, and for a match that gets none
  art: ReplayArtInput | null
  isArtComing: boolean
  // what the stage says while the players' portraits stand in for the art that isn't there
  note: string
  // asking the route again can bring the art
  canAskAgain: boolean
}

const drawingNotes: Record<Wait, string> = {
  short: 'Drawing the legends',
  long: 'Drawing the legends. Busy right now.',
  'very-long': 'Still in line to be drawn',
}

export const LOADING_NOTE = 'Loading the legends'
export const LOAD_FAILED_NOTE = "Couldn't load the legends"

type Waiting = Pick<Playable, 'art' | 'isArtComing' | 'note'>

function waitingOf(answer: ReplayAnswer, wait: Wait): Waiting | null {
  switch (answer.state) {
    case 'ready':
      return { art: answer.art, isArtComing: true, note: LOADING_NOTE }
    case 'drawing':
      return { art: null, isArtComing: true, note: drawingNotes[wait] }

    case 'failed': {
      if (answer.reason === 'art-failed') {
        return { art: null, isArtComing: false, note: "Couldn't draw the legends" }
      }

      return answer.reason === 'no-art'
        ? { art: null, isArtComing: false, note: 'Only ranked games are drawn in full' }
        : null
    }

    case 'parsing':
      return null
  }
}

function playableAnswer(answer: ReplayAnswer, wait: Wait): Omit<Playable, 'canAskAgain'> | null {
  if (answer.state === 'parsing' || !answer.match || !answer.timeline) {
    return null
  }

  const waiting = waitingOf(answer, wait)

  return waiting ? { id: answer.id, match: answer.match, timeline: answer.timeline, ...waiting } : null
}

// playableOf is the replay to play for a source, or null for one the frame can only say something about
export function playableOf(source: ReplaySource, wait: Wait): Playable | null {
  if (source.status === 'answered') {
    const playable = playableAnswer(source.answer, wait)

    return playable ? { ...playable, canAskAgain: false } : null
  }

  if (source.status === 'gave-up') {
    const playable = playableAnswer(source.answer, 'very-long')

    return playable ? { ...playable, canAskAgain: true } : null
  }

  return null
}
