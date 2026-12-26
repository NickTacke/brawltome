import type { MatchPlayer } from '../../match-players'
import { isTimed } from '../../places'
import type { MatchStory, StoryMoment } from '../match-story'
import type { Lesson } from '../player/lessons'
import { lessonName, readLessons } from '../player/lessons'
import { readLives } from '../player/lives'
import { damageOf, hardestFirst, momentsLostBy } from '../player/own-moments'

export type StopGroup = {
  key: string
  // a group without one is a stock, named by its number
  lesson: Lesson | null
  title: string
  // said over the replay while its moments play
  name: string
  note: string
  stops: StoryMoment[]
}

const timesShown = 5
const hardestShown = 2

// says so when the list leaves some out, as those that took a stock stand with their stock
function noteOf({ key, times, detail }: Lesson, stops: StoryMoment[]): string {
  const said = stops.length < times ? `${stops.length} of ${times}` : `${times}×`

  // how many chances there were is a third count, and what they could have dealt nobody knows
  return key === 'kills' ? said : `${said}, ${detail.toLowerCase()}`
}

// what the review goes through: the habits with their hardest times, then every stock lost. a moment is only in it once
export function readReview(story: MatchStory, { slot, player }: MatchPlayer): StopGroup[] {
  const lives = readLives(story, slot)
  const ends = lives.flatMap(({ end }) => end ?? [])
  const lessons = readLessons(story, player).filter(({ key }) => key !== 'early' && key !== 'enemy-move')
  const seen = new Set<StoryMoment>(ends)

  const habits = lessons.map((lesson) => {
    const stops = lesson.moments.filter((moment) => !seen.has(moment)).slice(0, timesShown)

    for (const stop of stops) {
      seen.add(stop)
    }

    return {
      key: lesson.key,
      lesson,
      title: lesson.title,
      name: lessonName(lesson),
      note: noteOf(lesson, stops),
      stops,
    }
  })

  const hardest = hardestFirst(momentsLostBy(story, slot).filter((moment) => !seen.has(moment))).slice(0, hardestShown)

  const strings: StopGroup = {
    key: 'hardest',
    lesson: null,
    title: 'Hardest hits',
    name: 'Hardest hits',
    note: `${Math.round(damageOf(hardest))} damage`,
    stops: hardest,
  }

  const stocks = lives.flatMap(({ number, end, won, stock }) =>
    end
      ? {
          key: `stock-${number}`,
          lesson: null,
          title: `${isTimed(story) ? 'Life' : 'Stock'} ${number}`,
          name: `${isTimed(story) ? 'Life' : 'Stock'} ${number}`,
          note: `${Math.round(damageOf(won))} dealt, ${Math.round(end.ko?.damage ?? stock.damageTaken)} taken`,
          stops: [end],
        }
      : [],
  )

  return [...habits, ...(habits.length === 0 ? [strings] : []), ...stocks].filter(({ stops }) => stops.length > 0)
}
