import { ordinalSuffix } from '../../../lib'
import type { Line } from './line-of'
import type { RowResult } from './match-row-model'
import { isLoss, isWin } from './outcome'

// a free for all has no score between two sides: a timed one has a place, a stock one only who was left
function freeForAllWord(result: RowResult | null): string {
  if (result?.kind === 'place') {
    return `${result.place}${ordinalSuffix(result.place)}`
  }

  if (isWin(result)) {
    return 'Won'
  }

  return isLoss(result) ? 'Lost' : 'FFA'
}

function toneOf(result: RowResult | null): string {
  if (isWin(result)) {
    return 'text-record-win'
  }

  return isLoss(result) ? 'text-record-loss' : 'text-text'
}

type ResultFigureProps = {
  line: Line
  // what a free for all says instead of a score
  word?: string
  size?: string
}

// how the match ended for the player it is read through, in the colour of that
export function ResultFigure({
  line,
  word = freeForAllWord(line.result),
  size = 'text-xl lg:text-2xl',
}: ResultFigureProps) {
  const { view, result } = line
  const figure = view.kind === 'versus' ? `${view.firstScore}–${view.secondScore}` : word

  return (
    <span className={`font-bold tracking-tight whitespace-nowrap tabular-nums ${size} ${toneOf(result)}`}>
      {figure}
    </span>
  )
}
