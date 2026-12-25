import { triesKept, triesText } from './tries'

const looks = { done: 'bg-record-win', missed: 'bg-record-loss', open: 'bg-white/[0.12]' }

function lookOf(isDone: boolean | undefined) {
  if (isDone === undefined) {
    return looks.open
  }

  return isDone ? looks.done : looks.missed
}

const places = Array.from({ length: triesKept }, (_, place) => place)

// the last ten, and nothing before the first. there is nothing to reach: an eleventh takes the place of the oldest
export function TenTries({ tries }: { tries: boolean[] }) {
  if (tries.length === 0) {
    return null
  }

  return (
    <span className="flex items-center gap-3 pointer-coarse:hidden">
      <span aria-hidden="true" className="flex gap-1">
        {places.map((place) => (
          <span key={place} data-try={tries[place]} className={`h-4.5 w-2 ${lookOf(tries[place])}`} />
        ))}
      </span>
      <span className="min-w-14 text-right font-semibold text-strong tabular-nums">{triesText(tries)}</span>
    </span>
  )
}
