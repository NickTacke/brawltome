import type { Clip } from '../clips/clip'
import type { MatchStory, StoryMoment } from '../match-story'
import { leadWords } from '../player/lead-words'
import { clipOfMoment } from '../player/moment-clip'

export type MomentClips = { clipOf: (moment: StoryMoment) => Clip | null; captionOf: (clip: Clip) => string }

// one clip for every moment, the same one each time, so a set can find it again, with what led to it
export function readMomentClips(story: MatchStory, slot: number): MomentClips {
  const clips = new Map(story.moments.map((moment) => [moment.key, clipOfMoment(story, moment)]))
  const byClip = new Map(story.moments.map((moment) => [`moment-${moment.key}`, moment]))

  return {
    clipOf: ({ key }) => clips.get(key) ?? null,
    captionOf: ({ key }) => {
      const moment = byClip.get(key)

      return moment ? leadWords(moment.lead, moment.victim === slot ? 'own' : 'theirs') : ''
    },
  }
}

export function clipsOfMoments({ clipOf }: MomentClips, moments: StoryMoment[]): Clip[] {
  return moments.flatMap((moment) => clipOf(moment) ?? [])
}
