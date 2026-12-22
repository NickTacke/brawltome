import type { CSSProperties } from 'react'
import { useMemo } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour } from '../../match-styles'
import { clipOfKo } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory, StoryKo } from '../match-story'
import { killingHitsOf } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import { koPictureOf } from '../replay/ko-picture'
import type { MatchReplay } from '../replay/match-replay'
import { closeUpAt } from '../replay/moment-picture'
import type { Picture } from '../replay/StillPicture'
import { StillPicture } from '../replay/StillPicture'
import { cardPress, picturePress } from './mark-look'
import { StatSection } from './StatSection'

// how much of the level a picture is high, in level units: close enough to see who hits whom, however wide it is
const levelHeight = 900

function pictureOf(ko: StoryKo, replay: MatchReplay | null): Picture {
  if (!replay) {
    return () => null
  }

  const exit = replay.exits.find((entry) => entry.ko === ko)

  if (!exit) {
    return closeUpAt(replay, ko.timeMs, [ko.victim])
  }

  return (aspectRatio) => koPictureOf(replay, exit, levelHeight * aspectRatio)(aspectRatio)
}

type KoCardProps = { ko: StoryKo; story: MatchStory; replay: MatchReplay | null; isTabStop: boolean }

// one KO: who went out at what damage, and who sent them with what
function KoCard({ ko, story, replay, isTabStop }: KoCardProps) {
  const mark = useClipMarks()
  const picture = useMemo(() => pictureOf(ko, replay), [ko, replay])
  const playerOf = (slot: number | null) => story.players.find((player) => player.slot === slot)
  const killer = playerOf(ko.killer)
  const victim = playerOf(ko.victim)
  const damage = formatDamage(ko.damage)
  const byWhom = killer && killer !== victim ? `${killer.name} knocks out ${victim?.name}` : `${victim?.name} falls out`

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(ko.timeMs)}, ${byWhom} at ${damage}`}
      className={`group flex min-w-0 flex-col overflow-hidden bg-raised text-left ${cardPress}`}
      {...mark([clipOfKo(story, ko)])}
    >
      <StillPicture
        picture={picture}
        label={`KO at ${damage}`}
        className={`h-44 w-full rounded-none max-2xl:h-36 max-sm:h-40 ${picturePress}`}
      />
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 px-2.5 pt-2.5 pb-3">
        <span className="flex items-center gap-2">
          {victim ? <LegendMark player={victim} slot={victim.slot} className="size-6 rounded" isDecorative /> : null}
          <span
            className="text-2xl leading-none font-bold tracking-tight tabular-nums"
            style={{ color: damageTextColour(ko.damage) }}
          >
            {damage}
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          {killer && killer !== victim ? (
            <LegendMark player={killer} slot={killer.slot} className="size-5 rounded" isDecorative />
          ) : null}
          <MoveChips hits={killingHitsOf(ko).slice(-1)} attacker={ko.killer} look="small" />
        </span>
      </span>
    </button>
  )
}

// one row on a wide screen, and rows of six where that leaves too little for each
function rowsOf(count: number): CSSProperties {
  return { '--row': count, '--short-row': Math.min(count, 6) }
}

type KosSectionProps = { story: MatchStory; replay: MatchReplay | null }

// every KO of the match in one row, in the order they happened
export function KosSection({ story, replay }: KosSectionProps) {
  if (story.kos.length === 0) {
    return null
  }

  return (
    <StatSection id="kos" title="KOs">
      <div
        role="toolbar"
        tabIndex={-1}
        aria-label="KOs"
        onKeyDown={walkMarks}
        className="grid gap-x-3 gap-y-5 outline-none max-sm:-mx-4 max-sm:auto-cols-[10rem] max-sm:grid-flow-col max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 sm:grid-cols-[repeat(var(--short-row),minmax(0,20rem))] 2xl:grid-cols-[repeat(var(--row),minmax(0,20rem))]"
        style={rowsOf(story.kos.length)}
      >
        {story.kos.map((ko, index) => (
          <KoCard key={`${ko.victim}-${ko.timeMs}`} ko={ko} story={story} replay={replay} isTabStop={index === 0} />
        ))}
      </div>
    </StatSection>
  )
}
