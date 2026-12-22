import type { MatchStory, StoryHit, StoryMoment } from '../match-story'
import { damageOf, hardestFirst, momentsLostBy, momentsWonBy } from './own-moments'

// a move that got a player their openings, with everything that came of it
export type Tool = {
  key: string
  opener: StoryHit
  count: number
  damage: number
  kos: number
  // the hardest first
  moments: StoryMoment[]
}

const toolsShown = 4
// a move that got in once is no tool yet
const fewestTimes = 2

function toolOf(key: string, opener: StoryHit, moments: StoryMoment[]): Tool {
  return {
    key,
    opener,
    count: moments.length,
    damage: damageOf(moments),
    kos: moments.filter(({ ko }) => ko !== null).length,
    moments: hardestFirst(moments),
  }
}

// the moves that got in, the one that did so most often first, and of two the one that led to more damage. a player
// whose every opener landed once keeps them all, as those are what they had
export function readTools(story: MatchStory, slot: number): Tool[] {
  const byOpener = new Map<string, StoryMoment[]>()

  for (const moment of momentsWonBy(story, slot)) {
    const [opener] = moment.hits
    const key = `${opener?.weapon}.${opener?.code}`

    byOpener.set(key, [...(byOpener.get(key) ?? []), moment])
  }

  const tools = [...byOpener].flatMap(([key, moments]) => {
    const opener = moments[0]?.hits[0]

    return opener ? [toolOf(key, opener, moments)] : []
  })

  const repeated = tools.filter(({ count }) => count >= fewestTimes)
  const kept = repeated.length > 0 ? repeated : tools

  return kept.toSorted((left, right) => right.count - left.count || right.damage - left.damage).slice(0, toolsShown)
}

// the damage an opening gave, the player's own beside the ones on them; null for a side without an opening
export type PerOpening = { own: number; theirs: number }

export function perOpeningOf(story: MatchStory, slot: number): PerOpening | null {
  const won = momentsWonBy(story, slot)
  const lost = momentsLostBy(story, slot)

  if (won.length === 0 || lost.length === 0) {
    return null
  }

  return { own: damageOf(won) / won.length, theirs: damageOf(lost) / lost.length }
}
