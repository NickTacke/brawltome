import { useMemo } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour } from '../../match-styles'
import { clipOfKo, clipOfLastMoments } from '../clips/clip'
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
import { killDiOf } from './stock-ends'

// a larger picture shows more of the way out than one in the list does
const levelWidth = 2100

function pictureOf({ ko, stock }: StockEnd, replay: MatchReplay | null): Picture {
  if (!replay) {
    return () => null
  }

  const exit = replay.exits.find((entry) => entry.ko === ko)

  return exit ? koPictureOf(replay, exit, levelWidth) : closeUpAt(replay, stock.endMs, [stock.slot])
}

function factsOf({ ko, stock, lastedMs }: StockEnd, replay: MatchReplay | null): string {
  const di = ko && replay ? killDiOf(ko, replay) : null
  const openings = `${stock.openingsLost} ${stock.openingsLost === 1 ? 'opening' : 'openings'}`

  return [`lasted ${momentClock(lastedMs)}`, openings, ...(di ? [`held ${di}`] : [])].join(' · ')
}

// what took the stock, by whom
function KilledBy({ end, story }: { end: StockEnd; story: MatchStory }) {
  const slot = end.ko?.killer ?? null
  const killer = story.players.find((player) => player.slot === slot)

  return (
    <span className="mt-1.5 flex items-start gap-2">
      {killer ? <LegendMark player={killer} slot={killer.slot} className="mt-0.5 size-5 rounded" /> : null}
      <MoveChips hits={end.hits} attacker={slot} />
    </span>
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
    <button
      type="button"
      aria-label={`Stock ${stock.index + 1}: ${title}`}
      className={`group min-w-0 self-start text-left max-sm:w-72 max-sm:shrink-0 max-sm:snap-center ${cardPress}`}
      {...mark([ko ? clipOfKo(story, ko) : clipOfLastMoments(stock)])}
    >
      <StillPicture picture={picture} label={title} className={`aspect-[2/1] ${picturePress}`} />
      <span className={`mt-2 flex items-baseline justify-between gap-x-3 ${isTeam ? 'sm:flex-col' : ''}`}>
        <span className="flex shrink-0 items-baseline gap-1.5">
          <span
            className="text-2xl leading-7 font-bold tracking-tight tabular-nums"
            style={{ color: damageTextColour(ko?.damage ?? stock.damageTaken) }}
          >
            {damage}
          </span>
          <span className={`text-[0.8125rem] font-bold ${ko ? 'text-strong' : 'text-soft'}`}>
            {ko ? 'KO' : 'still up'}
          </span>
        </span>
        <span className="truncate text-[0.8125rem] text-soft tabular-nums">{factsOf(end, replay)}</span>
      </span>
      {ko ? <KilledBy end={end} story={story} /> : null}
    </button>
  )
}
