import type { Clip } from '../clips/clip'
import { clipOfKo, clipToKo } from '../clips/clip'
import type { MatchStory, StoryMoment } from '../match-story'

// how far back a clip reaches for what led to its first hit
const longestLeadMs = 1200

function wholeClipOf(story: MatchStory, moment: StoryMoment): Clip | null {
  const opening = story.openings.find(({ index }) => `punish-${index}` === moment.key)

  if (opening) {
    return clipToKo(story, opening, moment.ko)
  }

  return moment.ko ? clipOfKo(story, moment.ko) : null
}

// an opening from what the hit player did before it, so the swing, jump or dodge that got them hit is seen too
export function clipOfMoment(story: MatchStory, moment: StoryMoment): Clip | null {
  const clip = wholeClipOf(story, moment)

  if (!clip) {
    return null
  }

  const leadMs = Math.min(moment.lead?.beforeMs ?? 0, longestLeadMs, clip.startMs)
  const hits = clip.hits.map((hit) => ({ ...hit, offsetMs: hit.offsetMs + leadMs }))

  return { ...clip, key: `moment-${moment.key}`, startMs: clip.startMs - leadMs, hits }
}
