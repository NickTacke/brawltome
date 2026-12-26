import type { ReplayAnswer, ReplayFailureReason, ReplayMatchInput } from '@brawltome/replay-viewer'
import { formatValue } from './format-value'

export type StateName = Exclude<ReplayAnswer['state'], 'failed'> | ReplayFailureReason

// the client's match has more fields than the viewer reads; this is the one that changes here
type ExampleMatch = ReplayMatchInput & { isCustom: boolean }

export type ReplayStatesData = {
  match: ExampleMatch
  // the ready answer as code; the match itself is megabytes and loads when a reader plays it
  readyCode: string
}

type NamedState<Name extends StateName> = { name: Name; note: string }

export const waysThere: ReadonlyArray<NamedState<Exclude<StateName, ReplayFailureReason>>> = [
  { name: 'parsing', note: 'The file is being read, for about 10 seconds or longer for an older patch.' },
  {
    name: 'drawing',
    note: 'The legends and the map are being drawn, for 10 to 20 seconds, longer when busy or for an older patch.',
  },
  { name: 'ready', note: 'Everything it takes to play the match.' },
]

export const failures: ReadonlyArray<NamedState<ReplayFailureReason>> = [
  { name: 'parse-failed', note: "The file couldn't be read." },
  {
    name: 'patch-not-supported',
    note: 'From before patch 8.03, or too new for the parser yet. Try a new one again after an update.',
  },
  { name: 'no-art', note: 'Only ranked and unranked games are drawn.' },
  { name: 'no-timeline', note: 'A custom room records no timeline.' },
  { name: 'art-failed', note: 'Drawing the match failed.' },
  {
    name: 'expired',
    note: 'The data was deleted, once its patch is gone or, for a custom room, a week after the upload.',
  },
]

export const noteOf = (state: StateName): string | undefined =>
  [...waysThere, ...failures].find(({ name }) => name === state)?.note

const id = '6f1c2a9e-3b4d-4e8a-9c71-2d5f8b0e4a13'

// the match as far as the answer has it: a file that wasn't read has none, and only a ranked or unranked game is drawn
function matchFor(reason: ReplayFailureReason, match: ExampleMatch): ExampleMatch | null {
  switch (reason) {
    case 'art-failed':
      return match
    case 'no-art':
      return { ...match, queue: 'other', isRanked: false }
    case 'no-timeline':
      return { ...match, queue: 'custom', isRanked: false, isCustom: true }
    case 'parse-failed':
    case 'patch-not-supported':
    case 'expired':
      return null
  }
}

// what getReplay answers in every state but ready
export function answerIn(state: Exclude<StateName, 'ready'>, match: ExampleMatch): ReplayAnswer {
  switch (state) {
    case 'parsing':
      return { state, id }
    case 'drawing':
      return { state, id, match }
    default:
      return { state: 'failed', id, reason: state, match: matchFor(state, match) }
  }
}

export function answerCode(state: StateName, { match, readyCode }: ReplayStatesData): string {
  const answer = state === 'ready' ? readyCode : formatValue(answerIn(state, match))

  return `await brawltome.getReplay(id)\n\n${answer}`
}

export function readyCodeOf(timeline: { startStep: number; endStep: number }): string {
  const steps = timeline.endStep - timeline.startStep

  return `{
  state: 'ready',
  id: '${id}',
  match: { /* the same as while drawing */ },
  timeline: { /* ${steps} steps */ },
  art: {
    manifestUrl: 'https://art.brawltome.app/…',
    baseUrl: 'https://art.brawltome.app',
  },
}`
}
