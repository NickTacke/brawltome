import type { SummaryPlayer } from '@brawltome/contracts'
import { LegendMark } from '../../LegendMark'
import { formatDamage } from '../../match-format'
import { slotColour } from '../../match-styles'
import { clipOfHit, clipOfKo } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { MatchStory, StoryKo } from '../match-story'
import { barWidth } from './DamageBar'
import { cardPress } from './mark-look'
import type { TeamDamage } from './team-damage'

type Taken = { key: string; victim: SummaryPlayer }

function takenOf(story: MatchStory, { victim, timeMs }: StoryKo): Taken[] {
  const player = story.players.find(({ slot }) => slot === victim)

  return player ? [{ key: `${timeMs}`, victim: player }] : []
}

type TeamHitsProps = { name: string; team: TeamDamage; most: number; story: MatchStory; className?: string }

// what a player did to their teammate: the bar's pieces in outline, and the teammate's face for a stock it took. the
// hits are few and small, so together they are one mark
export function TeamHits({ name, team, most, story, className = '' }: TeamHitsProps) {
  const mark = useClipMarks()
  const { player, damage, moves } = team
  const colour = slotColour(player.slot)
  // without the replay there are no hits to tell apart
  const whole = [{ key: 'whole', damage }]
  const pieces = moves.length > 0 ? moves.map(({ hit }) => ({ key: `${hit.timeMs}`, damage: hit.damage })) : whole
  const clips = moves.map(({ hit, ko }) => (ko ? clipOfKo(story, ko) : clipOfHit(hit)))
  const taken = moves.flatMap(({ ko }) => (ko ? takenOf(story, ko) : []))

  return (
    <button
      type="button"
      disabled={clips.length === 0}
      aria-label={`${name}, team damage: ${formatDamage(damage)}${taken.length > 0 ? ', took a stock' : ''}`}
      className={`-my-1 flex max-w-full min-w-0 items-center gap-2 justify-self-start py-1 transition-[filter] duration-100 enabled:hover:brightness-125 disabled:cursor-default ${cardPress} ${className}`}
      {...mark(clips)}
    >
      <span className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span className="text-lg leading-none font-bold text-strong tabular-nums">{formatDamage(damage)}</span>
        <span className="text-sm text-soft">team damage</span>
      </span>
      {/* a teammate hit a lot has its pieces drawn closer, never over the next player */}
      <span className="flex min-w-0 gap-0.5">
        {pieces.map((piece) => (
          <span
            key={piece.key}
            className="block h-4 min-w-1 rounded-[2px] border-[1.5px]"
            style={{
              width: barWidth(piece.damage, most),
              borderColor: colour,
              background: `color-mix(in oklab, ${colour} 22%, transparent)`,
            }}
          />
        ))}
      </span>
      {taken.map(({ key, victim }) => (
        <LegendMark key={key} player={victim} slot={victim.slot} className="size-5 rounded" />
      ))}
    </button>
  )
}
