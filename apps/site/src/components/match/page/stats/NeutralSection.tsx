import { useMemo, useState } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import { slotColour } from '../../match-styles'
import { clipToKo } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { MatchStory, StoryOpening } from '../match-story'
import { koAfter } from '../match-story'
import { MoreButton } from './MoreButton'
import { markPress } from './mark-look'
import type { NeutralCause } from './neutral-causes'
import { damageBySlot, readNeutralCauses } from './neutral-causes'
import { StatSection } from './StatSection'

const causesShown = 4
// the longest bar leaves this much for its damage in numbers
const roomAfter = '3.5rem'

type SideBarProps = {
  // whose damage it is: the player, or the other side
  players: MatchPlayer[]
  openings: StoryOpening[]
  damage: number
  isMore: boolean
  longest: number
  // room for the pictures of both sides, so all bars begin in one line
  pictures: number
  label: string
  story: MatchStory
}

// everything one side did this way, in one bar. two enemies each have their own part of it
function SideBar({ players, openings, damage, isMore, longest, pictures, label, story }: SideBarProps) {
  const mark = useClipMarks()
  const clips = openings.map((opening) => clipToKo(story, opening, koAfter(story, opening)))
  const times = openings.length === 1 ? 'once' : `${openings.length} times`

  return (
    <button
      type="button"
      disabled={clips.length === 0}
      aria-label={`${label} by ${players.map(({ player }) => player.name).join(' and ')}: ${formatDamage(damage)} damage, ${times}`}
      className={`flex h-7 w-full items-center gap-3 rounded max-lg:h-10 ${clips.length > 0 ? markPress : ''}`}
      {...mark(clips)}
    >
      <span className="flex shrink-0 justify-end gap-1.5" style={{ width: `${pictures * 1.625 - 0.375}rem` }}>
        {players.map(({ slot, player }) => (
          <LegendMark key={slot} player={player} slot={slot} className="size-5 rounded" isDecorative />
        ))}
      </span>
      <span className="flex h-full min-w-0 flex-1 items-center gap-2.5">
        {damage > 0 ? (
          <span
            className="flex h-5"
            style={{ width: `calc((100% - ${roomAfter}) * ${damage / Math.max(longest, 1)})` }}
          >
            {damageBySlot(openings).map((part) => (
              <span key={part.slot} style={{ flex: `${part.damage} 0 0`, background: slotColour(part.slot) }} />
            ))}
          </span>
        ) : null}
        <span className={`text-lg leading-none font-bold tabular-nums ${isMore ? 'text-strong' : 'text-soft'}`}>
          {formatDamage(damage)}
        </span>
      </span>
    </button>
  )
}

type CauseRowProps = {
  cause: NeutralCause
  picked: MatchPlayer
  enemies: MatchPlayer[]
  longest: number
  story: MatchStory
}

function CauseRow({ cause, picked, enemies, longest, story }: CauseRowProps) {
  const { label, won, lost, damageWon, damageLost } = cause
  const shared = { label, longest, story, pictures: enemies.length }

  return (
    <div>
      <h3 className="mb-1 font-semibold text-strong">{label}</h3>
      <SideBar {...shared} players={[picked]} openings={won} damage={damageWon} isMore={damageWon >= damageLost} />
      <SideBar {...shared} players={enemies} openings={lost} damage={damageLost} isMore={damageLost >= damageWon} />
    </div>
  )
}

type NeutralSectionProps = { story: MatchStory; players: MatchPlayer[]; picked: MatchPlayer }

// what each way into an opening did for the player, and for the other side against them
export function NeutralSection({ story, players, picked }: NeutralSectionProps) {
  const [isWhole, setIsWhole] = useState(false)
  const { slot, player, insight } = picked
  const causes = useMemo(() => readNeutralCauses(story.openings, insight.neutral.causes, slot), [story, insight, slot])
  const longest = Math.max(0, ...causes.flatMap(({ damageWon, damageLost }) => [damageWon, damageLost]))
  const enemies = players.filter((other) => other.player.side !== player.side)
  const more = causes.length - causesShown

  return (
    <StatSection id="neutral" title="How neutral was won" shortTitle="neutral">
      {causes.length === 0 ? <p className="text-soft">No openings either way</p> : null}
      <div className="grid gap-x-14 gap-y-4 xl:grid-cols-2">
        {(isWhole ? causes : causes.slice(0, causesShown)).map((cause) => (
          <CauseRow key={cause.cause} cause={cause} picked={picked} enemies={enemies} longest={longest} story={story} />
        ))}
      </div>
      {more > 0 ? <MoreButton isWhole={isWhole} label={`${more} more`} onPress={() => setIsWhole(!isWhole)} /> : null}
    </StatSection>
  )
}
