import type { Clip } from '../clips/clip'
import type { MatchStory, StoryMoment } from '../match-story'
import { clipOfMoment } from '../player/moment-clip'

// a clip for each cell of a strip out of the moments it could show, the best first, so that no two show the same one
// while there is another. who has the fewest to pick from picks first. cells that have to share get the very same clip
export function clipsOfEach(story: MatchStory, choices: StoryMoment[][]): Array<Clip | null> {
  const clips = new Map<StoryMoment, Clip | null>()
  const picked = new Map<StoryMoment[], StoryMoment>()

  for (const moments of choices.toSorted((left, right) => left.length - right.length)) {
    const moment = moments.find((each) => !clips.has(each)) ?? moments[0]

    if (!moment) {
      continue
    }

    if (!clips.has(moment)) {
      clips.set(moment, clipOfMoment(story, moment))
    }

    picked.set(moments, moment)
  }

  return choices.map((moments) => {
    const moment = picked.get(moments)

    return moment ? (clips.get(moment) ?? null) : null
  })
}
