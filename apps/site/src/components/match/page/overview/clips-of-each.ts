import type { Clip } from '../clips/clip'
import type { MatchStory, StoryMoment } from '../match-story'
import { clipOfMoment } from '../player/moment-clip'

// which cell each moment is shown by, as many cells as possible with one of their own. a cell takes its best moment
// that is free. where none is, a cell that holds one of its moments moves on to another it could show
function seatsOf(choices: StoryMoment[][]): Map<StoryMoment, number> {
  const seats = new Map<StoryMoment, number>()

  const seat = (cell: number, asked: Set<StoryMoment>): boolean => {
    const moments = choices[cell] ?? []
    const free = moments.find((moment) => !seats.has(moment))

    if (free) {
      seats.set(free, cell)

      return true
    }

    return moments.some((moment) => {
      const holder = seats.get(moment)

      if (holder === undefined || asked.has(moment) || !seat(holder, asked.add(moment))) {
        return false
      }

      seats.set(moment, cell)

      return true
    })
  }

  for (const cell of choices.keys()) {
    seat(cell, new Set())
  }

  return seats
}

// a clip for each cell of a strip out of the moments it could show, the best first, and no two the same while there is
// another. cells that have to share a moment get the very same clip
export function clipsOfEach(story: MatchStory, choices: StoryMoment[][]): Array<Clip | null> {
  const seats = seatsOf(choices)
  const clips = new Map([...seats.keys()].map((moment) => [moment, clipOfMoment(story, moment)]))

  return choices.map((moments, cell) => {
    const own = moments.find((moment) => seats.get(moment) === cell) ?? moments[0]

    return own ? (clips.get(own) ?? null) : null
  })
}
