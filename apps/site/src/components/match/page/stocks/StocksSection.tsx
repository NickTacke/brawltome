import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { formatDamage, momentClock } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import { damageTextColour, slotColour } from '../../match-styles'
import { isTimed } from '../../places'
import { WeaponIcon } from '../../WeaponIcon'
import { useClipMarks } from '../clips/clip-marks'
import { MarkFilm } from '../film/MarkFilm'
import type { MatchStory, StoryMoment } from '../match-story'
import { LessonTitle } from '../player/LessonTitle'
import type { Lesson } from '../player/lessons'
import { lessonName, readLessons } from '../player/lessons'
import type { Life } from '../player/lives'
import { readLives } from '../player/lives'
import { damageOf } from '../player/own-moments'
import type { MatchReplay } from '../replay/match-replay'
import { StatSection } from '../stats/StatSection'
import type { MomentClips } from './moment-clips'
import { clipsOfMoments, readMomentClips } from './moment-clips'

type PieceProps = { moment: StoryMoment; clips: MomentClips; set: StoryMoment[]; isLit: boolean; isThick: boolean }

const longestMove = 'sLight'.length

// one opening, as wide as the damage it did
function Piece({ moment, clips, set, isLit, isThick }: PieceProps) {
  const mark = useClipMarks('float')
  const clip = clips.clipOf(moment)
  const all = clipsOfMoments(clips, set)
  const [first] = moment.hits
  // a gadget goes by its name, which its icon says too where it doesn't fit
  const isLongName = (first?.code.length ?? 0) > longestMove

  return (
    <button
      type="button"
      aria-label={`${momentClock(moment.startMs)}, ${moment.hits.map(({ code }) => code).join(', ')}, ${formatDamage(moment.damage)}`}
      className={`@container flex min-w-[3px] basis-0 overflow-hidden transition-[filter,opacity] duration-100 enabled:cursor-pointer enabled:hover:brightness-125 focus-visible:outline-2 focus-visible:outline-primary ${isLit ? '' : 'opacity-20'}`}
      style={{ flexGrow: moment.damage, background: slotColour(moment.attacker ?? moment.victim) }}
      {...(clip ? mark([clip], { clips: all, index: Math.max(all.indexOf(clip), 0) }) : { disabled: true })}
    >
      {isThick ? (
        <span className="flex size-full min-w-0 flex-col justify-center gap-1.5 px-2.5 text-left text-white @max-[2.4rem]:items-center @max-[2.4rem]:px-0">
          <span className="numeric hidden text-xl leading-none font-bold @[1.4rem]:block">
            {formatDamage(moment.damage)}
          </span>
          <span className="hidden items-center gap-1 text-[0.8125rem] leading-none font-semibold whitespace-nowrap @[4.2rem]:flex">
            <WeaponIcon weapon={first?.weapon ?? ''} className="size-3.5" isDecorative />
            <span className={isLongName ? 'hidden @[7.5rem]:inline' : ''}>{first?.code}</span>
          </span>
        </span>
      ) : null}
    </button>
  )
}

type LifeRowProps = {
  life: Life
  mostDamage: number
  lit: Lesson | null
  clips: MomentClips
  slot: number
  hasTeams: boolean
  word: string
}

function KoWords({ life }: { life: Life }) {
  const ko = life.end?.ko

  if (!ko) {
    return <span className="text-soft">Survived</span>
  }

  return (
    <span className="flex items-center gap-1.5 text-soft">
      {ko.weapon ? <WeaponIcon weapon={ko.weapon} className="size-4" isDecorative /> : null}
      <span className="font-semibold text-text">{ko.code}</span> at {momentClock(ko.timeMs)}
    </span>
  )
}

const smallestRest = 3

function LifeRow({ life, mostDamage, lit, clips, slot, hasTeams, word }: LifeRowProps) {
  const { number, lost, won, end, stock } = life
  const widthOf = (damage: number) => `calc((100% - var(--figure-room)) * ${damage / mostDamage})`
  const dealt = damageOf(won)
  // a stock that went early is all of it
  const isWholeLit = lit?.key === 'early' && end !== null && lit.moments.includes(end)
  const isLit = (moment: StoryMoment) => !lit || isWholeLit || lit.moments.includes(moment)
  // what no enemy's opening did, as a teammate's hits
  const rest = stock.damageTaken - damageOf(lost)

  return (
    <div
      data-set={`${word} ${number}`}
      className="grid grid-cols-[10rem_minmax(0,1fr)] items-start gap-x-6 max-lg:grid-cols-1 max-lg:gap-y-3"
    >
      <div>
        <h3 className="text-xl leading-tight font-bold text-strong">
          {word} {number}
        </h3>
        <p className="mt-1.5 text-sm">
          <KoWords life={life} />
        </p>
      </div>
      <div className="grid gap-1.5 [--figure-room:8.5rem] max-sm:[--figure-room:3.75rem]">
        <div className="flex h-[4.25rem] items-center gap-4 max-sm:h-14 max-sm:gap-2">
          <div
            className="flex h-full flex-none gap-[3px] overflow-hidden rounded-md"
            style={{ width: widthOf(Math.max(stock.damageTaken, damageOf(lost))) }}
          >
            {lost.map((moment) => (
              <Piece key={moment.key} moment={moment} clips={clips} set={lost} isLit={isLit(moment)} isThick />
            ))}
            {rest >= smallestRest ? (
              <span
                className={`@container flex min-w-0 basis-0 items-center bg-white/15 transition-opacity duration-100 ${lit ? 'opacity-20' : ''}`}
                style={{ flexGrow: rest }}
              >
                <span className="flex flex-col gap-1.5 px-2.5 text-strong">
                  <span className="numeric hidden text-xl leading-none font-bold @[2.6rem]:block">
                    {formatDamage(rest)}
                  </span>
                  <span className="hidden text-[0.8125rem] leading-none font-semibold whitespace-nowrap @[5.6rem]:block">
                    {hasTeams ? 'Teammate' : 'Other'}
                  </span>
                </span>
              </span>
            ) : null}
          </div>
          <span className="flex items-baseline gap-2 whitespace-nowrap">
            {end?.ko ? <span className="font-bold text-strong max-sm:hidden">KO</span> : null}
            <span
              className="numeric text-[2.45rem] leading-none font-bold tracking-tight max-sm:text-2xl"
              style={{ color: damageTextColour(end?.ko?.damage ?? stock.damageTaken) }}
            >
              {formatDamage(end?.ko?.damage ?? stock.damageTaken)}
            </span>
          </span>
        </div>
        <div className="flex h-6 items-center gap-4 max-sm:gap-2">
          {won.length > 0 ? (
            <div
              className="flex h-full flex-none gap-[3px] overflow-hidden rounded-[5px]"
              style={{ width: widthOf(dealt) }}
            >
              {won.map((moment) => (
                <Piece key={moment.key} moment={moment} clips={clips} set={won} isLit={isLit(moment)} isThick={false} />
              ))}
            </div>
          ) : null}
          <span className="text-sm whitespace-nowrap text-soft">
            <span className="numeric text-lg leading-none font-bold" style={{ color: slotColour(slot) }}>
              {formatDamage(dealt)}
            </span>
            <span className="max-sm:hidden"> dealt</span>
          </span>
        </div>
      </div>
    </div>
  )
}

type LessonMarkProps = {
  lesson: Lesson
  clips: MomentClips
  isOn: boolean
  onPoint: (lesson: Lesson | null) => void
  onPin: () => void
}

// pointing at it lights its times up in the bars, and a press keeps them lit
function LessonMark({ lesson, clips, isOn, onPoint, onPin }: LessonMarkProps) {
  const mark = useClipMarks('page')
  const own = useMemo(() => clipsOfMoments(clips, lesson.moments), [clips, lesson])

  return (
    <div
      data-set={lessonName(lesson)}
      className={`flex min-w-0 items-center gap-5 rounded-lg pr-4 transition-colors ${isOn ? 'bg-raised' : 'bg-white/[0.04] hover:bg-white/[0.07]'}`}
      onPointerEnter={() => onPoint(lesson)}
      onPointerLeave={() => onPoint(null)}
    >
      <button
        type="button"
        aria-pressed={isOn}
        onClick={onPin}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 py-3.5 pl-4 text-left"
      >
        <span className="numeric min-w-9 text-[2rem] leading-none font-bold tracking-tight text-strong">
          {lesson.times}×
        </span>
        <span className="min-w-0 text-[1.0625rem]">
          <LessonTitle lesson={lesson} iconSize="size-5" />
          <span className="mt-1 block text-sm leading-tight text-soft">{lesson.detail}</span>
        </span>
      </button>
      {lesson.practice ? (
        <Link
          to="/learn"
          search={{ do: lesson.practice }}
          className="text-sm font-semibold text-soft underline decoration-white/25 max-sm:hidden underline-offset-4 hover:text-strong"
        >
          Practice
        </Link>
      ) : null}
      <button
        type="button"
        className="h-9 cursor-pointer rounded-md bg-strong px-3.5 text-sm font-bold text-ink hover:bg-white disabled:opacity-40"
        {...mark(own)}
      >
        Watch
      </button>
    </div>
  )
}

type StocksSectionProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

// every stock of a player as the hits that took it, and under it what they landed meanwhile
export function StocksSection({ story, replay, picked }: StocksSectionProps) {
  const { slot, player } = picked
  const lives = useMemo(() => readLives(story, slot), [story, slot])
  const lessons = useMemo(() => readLessons(story, player), [story, player])
  const clips = useMemo(() => readMomentClips(story, slot), [story, slot])
  const [pinned, setPinned] = useState<Lesson | null>(null)
  const [pointed, setPointed] = useState<Lesson | null>(null)
  const mostDamage = Math.max(1, ...lives.flatMap(({ stock, won }) => [stock.damageTaken, damageOf(won)]))

  return (
    <StatSection id="stocks" title={isTimed(story) ? 'Lives' : 'Stocks'}>
      {lessons.length > 0 ? (
        <div className="mb-9 grid gap-3 lg:grid-cols-3">
          {lessons.map((lesson) => (
            <LessonMark
              key={lesson.key}
              lesson={lesson}
              clips={clips}
              isOn={pinned?.key === lesson.key}
              onPoint={setPointed}
              onPin={() => setPinned(pinned?.key === lesson.key ? null : lesson)}
            />
          ))}
        </div>
      ) : null}
      <div className="grid gap-8">
        {lives.map((life) => (
          <LifeRow
            key={life.number}
            life={life}
            mostDamage={mostDamage}
            lit={pointed ?? pinned}
            clips={clips}
            slot={slot}
            word={isTimed(story) ? 'Life' : 'Stock'}
            hasTeams={story.sides.some(({ players }) => players.length > 1)}
          />
        ))}
      </div>
      {replay ? <MarkFilm replay={replay} captionOf={clips.captionOf} /> : null}
    </StatSection>
  )
}
