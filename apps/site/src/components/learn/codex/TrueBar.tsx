import { barOf, trueRangeOf } from './true-range'

// where between 0 and 150% it is true
export function TrueBar({ trueAt }: { trueAt: number[] }) {
  const range = trueRangeOf(trueAt)

  if (!range) {
    return null
  }

  return (
    <span aria-hidden="true" className="relative h-1.5 w-20 shrink-0 bg-white/[0.12]">
      <span className="absolute inset-y-0 min-w-1 bg-soft" style={barOf(range)} data-true-range />
    </span>
  )
}
