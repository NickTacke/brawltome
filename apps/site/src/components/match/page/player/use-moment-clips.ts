import { useMemo } from 'react'
import type { Clip } from '../clips/clip'
import type { MatchStory, StoryMoment } from '../match-story'
import { clipOfMoment } from './moment-clip'

export type MomentClip = { moment: StoryMoment; clip: Clip }

// the times of a finding with the clip each plays, and those clips as the set the replay steps through
export function useMomentClips(story: MatchStory, moments: StoryMoment[]): { shown: MomentClip[]; clips: Clip[] } {
  return useMemo(() => {
    const shown = moments.flatMap((moment) => {
      const clip = clipOfMoment(story, moment)

      return clip ? [{ moment, clip }] : []
    })

    return { shown, clips: shown.map(({ clip }) => clip) }
  }, [story, moments])
}
