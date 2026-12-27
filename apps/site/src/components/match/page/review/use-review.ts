import type { MatchInsights } from '@brawltome/contracts'
import { useCallback, useMemo, useState } from 'react'
import type { KnownPlayers } from '../../opening-player'
import { usePickedPlayer } from '../../use-picked-player'
import type { MatchStory, StoryMoment } from '../match-story'
import { useLatest } from '../use-latest'
import { readReview } from './review-stops'

type ReviewArgs = {
  insights: MatchInsights
  story: MatchStory
  known: KnownPlayers
  goTo: (moment: StoryMoment) => void
  // the review is no longer what is watched
  onLeave: () => void
}

// the page's one player, their review and where in it the replay is
export function useReview({ insights, story, known, goTo, onLeave }: ReviewArgs) {
  const { players, picked, own, pick, settle } = usePickedPlayer(insights, known)
  const [index, setIndex] = useState<number | null>(null)
  const onLeaveRef = useLatest(onLeave)
  const groups = useMemo(() => (picked ? readReview(story, picked) : []), [story, picked])
  const stops = useMemo(() => groups.flatMap((group) => group.stops), [groups])
  const current = index === null ? null : (stops[index] ?? null)

  // it ends at its last stop and doesn't go round, as it is watched from the first one
  const playAt = (next: number) => {
    const moment = stops[next]

    if (moment && picked) {
      // the player who is watched stays, also when the account is read after this
      pick(picked.slot)
      setIndex(next)
      goTo(moment)
    }
  }

  const leave = useCallback(() => {
    setIndex(null)
    onLeaveRef.current()
  }, [onLeaveRef])

  // the same between renders, so the sections below aren't drawn again with the page
  const pickPlayer = useCallback(
    (slot: number) => {
      pick(slot)
      leave()
    },
    [pick, leave],
  )

  return {
    players,
    picked,
    own,
    pick: pickPlayer,
    settle,
    groups,
    current,
    group: groups.find((group) => current !== null && group.stops.includes(current)) ?? null,
    index,
    count: stops.length,
    step: (direction: -1 | 1) => playAt(index === null ? 0 : index + direction),
    start: () => playAt(0),
    again: () => playAt(index ?? 0),
    play: (moment: StoryMoment) => playAt(stops.indexOf(moment)),
    leave,
  }
}

export type Review = ReturnType<typeof useReview>
