import { useMemo, useState } from 'react'
import type { MatchPlayer } from '../../match-players'
import { isTimed } from '../../places'
import { MarkFilm } from '../film/MarkFilm'
import type { MatchStory } from '../match-story'
import { readLessons } from '../player/lessons'
import { readLives } from '../player/lives'
import { damageOf } from '../player/own-moments'
import type { MatchReplay } from '../replay/match-replay'
import { StatSection } from '../stats/StatSection'
import { LessonMark } from './LessonMark'
import { LifeRow, takenBy } from './LifeRow'
import { readMomentClips } from './moment-clips'

type StocksSectionProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

// every stock of a player as the hits that took it, and under it what they landed meanwhile
export function StocksSection({ story, replay, picked }: StocksSectionProps) {
  const { slot, player } = picked
  const lives = useMemo(() => readLives(story, slot), [story, slot])
  const lessons = useMemo(() => readLessons(story, player), [story, player])
  const clips = useMemo(() => readMomentClips(story, slot), [story, slot])
  // by key, as the lessons are read again once the timeline is there
  const [pinned, setPinned] = useState<string | null>(null)
  const [pointed, setPointed] = useState<string | null>(null)
  const lit = lessons.find(({ key }) => key === (pointed ?? pinned)) ?? null
  const side = story.sides.find(({ players }) => players.some((own) => own.slot === slot))
  const teammates = side?.players.filter((own) => own.slot !== slot) ?? []
  const mostTaken = Math.max(1, ...lives.map(takenBy))
  const mostDamage = Math.max(mostTaken, ...lives.map(({ won }) => damageOf(won)))

  return (
    <StatSection id="stocks" title={isTimed(story) ? 'Lives' : 'Stocks'}>
      {lessons.length > 0 ? (
        <div className="mb-9 grid gap-3 lg:grid-cols-3">
          {lessons.map((lesson) => (
            <LessonMark
              key={lesson.key}
              lesson={lesson}
              clips={clips}
              isOn={pinned === lesson.key}
              onPoint={setPointed}
              onPin={() => setPinned(pinned === lesson.key ? null : lesson.key)}
            />
          ))}
        </div>
      ) : null}
      <div className="grid gap-8">
        {lives.map((life) => (
          <LifeRow
            key={life.number}
            life={life}
            players={story.players}
            mostDamage={mostDamage}
            mostTaken={mostTaken}
            lit={lit}
            clips={clips}
            slot={slot}
            word={isTimed(story) ? 'Life' : 'Stock'}
            teammates={teammates}
          />
        ))}
      </div>
      {replay ? <MarkFilm replay={replay} captionOf={clips.captionOf} /> : null}
    </StatSection>
  )
}
