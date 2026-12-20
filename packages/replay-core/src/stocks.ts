// a player's stocks as spans of steps, so a view can show one life at a time. no Node APIs
import type { Timeline } from './timeline.ts'

// one life: from the spawn or respawn to the next one (or the match's end), the KO flight included
export type Stock = { fromStep: number; toStep: number }

function startsStock(previous: string | undefined, status: string): boolean {
  if (status === 'spawning' || status === 'respawning') {
    return true
  }

  // a timeline may go from ko straight back to play
  return previous === 'ko' && (status === 'live' || status === 'held')
}

// stocksOf lists a player's stocks in order; a timeline that records no status is one stock
export function stocksOf(timeline: Timeline, slot: number): Stock[] {
  const status = timeline.state[String(slot)]?.status ?? []
  const starts = [timeline.startStep]
  let previous: string | undefined

  for (const [step, value] of status) {
    if (step > timeline.startStep && startsStock(previous, value)) {
      starts.push(step)
    }

    previous = value
  }

  return starts.map((fromStep, index) => ({ fromStep, toStep: starts[index + 1] ?? timeline.endStep }))
}

// stockAt is the stock a step falls in: the one from the latest spawn at or before it
export function stockAt<Span extends Stock>(stocks: Span[], step: number): Span | undefined {
  let current: Span | undefined

  for (const stock of stocks) {
    if (stock.fromStep > step) {
      break
    }

    current = stock
  }

  return current
}
