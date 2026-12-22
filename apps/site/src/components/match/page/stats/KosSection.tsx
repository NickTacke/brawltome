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
import { StillPicture } from '../replay/StillPicture'
import { cardPress, picturePress } from './mark-look'
import { StatSection } from './StatSection'

// close enough to see who hits whom in a small picture, in level units
const levelWidth = 1000

function pictureOf(ko: StoryKo, replay: MatchReplay | null) {
  if (!replay) {
    return () => null
  }

  const exit = replay.exits.find((entry) => entry.ko === ko)

  return exit ? koPictureOf(replay, exit, levelWidth) : closeUpAt(replay, ko.timeMs, [ko.victim])
}

type KoCardProps = { ko: StoryKo; story: MatchStory; replay: MatchReplay | null; isTabStop: boolean }

// one KO as the game's own feed says it: who, with what, whom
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
      className={`group relative min-w-0 text-left ${cardPress}`}
      {...mark([clipOfKo(story, ko)])}
    >
      <StillPicture picture={picture} label={`KO at ${damage}`} className={`aspect-[3/2] ${picturePress}`} />
      <span className="mt-2 flex items-center gap-1">
        {killer && killer !== victim ? (
          <LegendMark player={killer} slot={killer.slot} className="size-5 rounded" isDecorative />
        ) : null}
        <MoveChips hits={killingHitsOf(ko).slice(-1)} attacker={ko.killer} look="small" />
        {victim ? <LegendMark player={victim} slot={victim.slot} className="size-5 rounded" isDecorative /> : null}
      </span>
      <span
        className="absolute top-1.5 left-1.5 rounded bg-ink/85 px-1.5 py-1 text-sm leading-none font-bold tabular-nums"
        style={{ color: damageTextColour(ko.damage) }}
      >
        {damage}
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
        className="grid gap-x-3 gap-y-5 outline-none max-sm:-mx-4 max-sm:auto-cols-[10rem] max-sm:grid-flow-col max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 sm:grid-cols-[repeat(var(--short-row),minmax(0,18rem))] 2xl:grid-cols-[repeat(var(--row),minmax(0,18rem))]"
        style={rowsOf(story.kos.length)}
      >
        {story.kos.map((ko, index) => (
          <KoCard key={`${ko.victim}-${ko.timeMs}`} ko={ko} story={story} replay={replay} isTabStop={index === 0} />
        ))}
      </div>
    </StatSection>
  )
}
