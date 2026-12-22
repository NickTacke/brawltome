import { useMemo } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage } from '../../match-format'
import { clipOfKo, clipOfLastMoments, clipOfOpening } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import { koPictureOf } from '../replay/ko-picture'
import type { MatchReplay } from '../replay/match-replay'
import { closeUpAt } from '../replay/moment-picture'
import type { Picture } from '../replay/StillPicture'
import { StillPicture } from '../replay/StillPicture'
import { cardPress, picturePress } from './mark-look'
import type { StockEnd } from './stock-ends'

// a larger picture shows more of the way out than one in the list does
const levelWidth = 2100

function pictureOf({ ko, stock }: StockEnd, replay: MatchReplay | null): Picture {
  if (!replay) {
    return () => null
  }

  const exit = replay.exits.find((entry) => entry.ko === ko)

  return exit ? koPictureOf(replay, exit, levelWidth) : closeUpAt(replay, stock.endMs, [stock.slot])
}

// what took the stock, by whom
function EndedBy({ end, story }: { end: StockEnd; story: MatchStory }) {
  const slot = end.ko?.killer ?? null
  const killer = story.players.find((player) => player.slot === slot)

  if (!end.ko || !killer) {
    return <span className="text-sm leading-7 text-soft">{end.ko ? 'sd' : 'still up'}</span>
  }

  return (
    <span className="flex min-w-0 items-start gap-2">
      <LegendMark player={killer} slot={killer.slot} className="mt-0.5 size-6 rounded" />
      <MoveChips hits={end.hits} attacker={slot} look="plain" />
    </span>
  )
}

// it lies over the rest of the card, which is a mark of its own
function LivedMark({ end, story }: { end: StockEnd; story: MatchStory }) {
  const mark = useClipMarks()
  const { lived } = end

  return (
    <button
      type="button"
      className={`relative flex h-7 items-center text-sm text-soft underline decoration-line decoration-2 underline-offset-4 transition-colors hover:text-strong max-lg:h-11 ${cardPress}`}
      {...mark(lived.map((opening) => clipOfOpening(story, opening)))}
    >
      {lived.length === 1 ? 'lived a kill chance' : `lived ${lived.length} kill chances`}
    </button>
  )
}

type StockCardProps = { end: StockEnd; story: MatchStory; replay: MatchReplay | null; isTeam: boolean }

// one life by how it ended: the way out, the damage it went at and what took it
export function StockCard({ end, story, replay, isTeam }: StockCardProps) {
  const mark = useClipMarks()
  const picture = useMemo(() => pictureOf(end, replay), [end, replay])
  const { ko, stock } = end
  const damage = formatDamage(ko?.damage ?? stock.damageTaken)
  const title = ko ? `KO at ${damage}` : `Still up at ${damage}`

  return (
    <div className="group relative min-w-0 self-start max-sm:w-72 max-sm:shrink-0 max-sm:snap-center">
      <StillPicture
        picture={picture}
        label={title}
        className={`${isTeam ? 'aspect-[2/1]' : 'aspect-[2/1] xl:aspect-[5/2]'} ${picturePress}`}
      />
      <button
        type="button"
        aria-label={`Stock ${stock.index + 1}: ${title}`}
        className={`absolute inset-0 ${cardPress}`}
        {...mark([ko ? clipOfKo(story, ko) : clipOfLastMoments(stock)])}
      />
      <div className="mt-2.5 flex flex-wrap items-start gap-x-3 gap-y-1">
        <span className="text-2xl leading-7 font-bold tracking-tight text-strong tabular-nums">{damage}</span>
        <EndedBy end={end} story={story} />
        {end.lived.length > 0 ? (
          <span className={isTeam ? 'basis-full' : 'max-xl:basis-full xl:ml-auto'}>
            <LivedMark end={end} story={story} />
          </span>
        ) : null}
      </div>
    </div>
  )
}
