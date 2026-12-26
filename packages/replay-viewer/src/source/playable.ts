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
  // the match doesn't open before its art is there. art that is drawn long after the others leaves it to the portraits,
  // so nobody is kept waiting for good
  waitsForArt: boolean
  // what the stage says while the players' portraits stand in for the art that isn't there
  note: string
  // asking the route again can bring the art
  canAskAgain: boolean
}

const drawingNotes: Record<Wait, string> = {
  short: 'Drawing legends',
  long: 'Drawing legends, busy',
  'very-long': 'Still in line',
}

export const LOADING_NOTE = 'Loading legends'
export const LOADING_MAP_NOTE = 'Loading the map'
export const LOAD_FAILED_NOTE = "Legends didn't load"

type Waiting = Pick<Playable, 'art' | 'isArtComing' | 'waitsForArt' | 'note'>

const withoutArt = (note: string): Waiting => ({ art: null, isArtComing: false, waitsForArt: false, note })

function waitingOf(answer: ReplayAnswer, wait: Wait): Waiting | null {
  switch (answer.state) {
    case 'ready':
      return { art: answer.art, isArtComing: true, waitsForArt: true, note: LOADING_NOTE }
    case 'drawing':
      return { art: null, isArtComing: true, waitsForArt: wait === 'short', note: drawingNotes[wait] }

    case 'failed': {
      if (answer.reason === 'art-failed') {
        return withoutArt("Legends couldn't be drawn")
      }

      return answer.reason === 'no-art' ? withoutArt('Unranked, portraits only') : null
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
