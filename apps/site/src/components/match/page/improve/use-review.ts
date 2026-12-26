import type { MatchInsights } from '@brawltome/contracts'
import { useMemo, useState } from 'react'
import { usePickedPlayer } from '../../use-picked-player'
import type { MatchStory, StoryMoment } from '../match-story'
import { readReview } from './review-stops'

type ReviewArgs = { insights: MatchInsights; story: MatchStory; goTo: (moment: StoryMoment) => void }

// one player's review and where in it the replay is
export function useReview({ insights, story, goTo }: ReviewArgs) {
  const { players, picked, pick } = usePickedPlayer(insights, 'loser')
  const [index, setIndex] = useState<number | null>(null)
  const groups = useMemo(() => (picked ? readReview(story, picked) : []), [story, picked])
  const stops = useMemo(() => groups.flatMap((group) => group.stops), [groups])
  const current = index === null ? null : (stops[index] ?? null)

  const playAt = (next: number) => {
    const moment = stops[next]

    if (moment) {
      setIndex(next)
      goTo(moment)
    }
  }

  return {
    players,
    picked,
    pick: (slot: number) => {
      pick(slot)
      setIndex(null)
    },
    groups,
    current,
    name: groups.find((group) => current !== null && group.stops.includes(current))?.name ?? '',
    index,
    count: stops.length,
    step: (direction: -1 | 1) => playAt(index === null ? 0 : (index + direction + stops.length) % stops.length),
    start: () => playAt(0),
    again: () => playAt(index ?? 0),
    play: (moment: StoryMoment) => playAt(stops.indexOf(moment)),
    leave: () => setIndex(null),
  }
}
