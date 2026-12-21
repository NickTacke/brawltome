import { useMemo } from 'react'
import { smallCaps } from '../../../player/player-styles'
import { formatDamage, momentClock } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import { clipOfHit, clipOfKo } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { MarkText } from './MarkText'
import { markPress, markStyle } from './mark-look'
import { PlayerName } from './PlayerName'
import { StatSection } from './StatSection'
import type { TeamDamage, TeamMove } from './team-damage'
import { readTeamDamage } from './team-damage'

// the longest row leaves room for the marks that are wider than their damage
const longestShare = 0.9

type MoveMarkProps = { move: TeamMove; most: number; story: MatchStory; isTabStop: boolean }

function MoveMark({ move, most, story, isTabStop }: MoveMarkProps) {
  const mark = useClipMarks()
  const { hit, ko } = move

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(hit.timeMs)}, ${hit.code} for ${formatDamage(hit.damage)}${ko ? ', KO' : ''}`}
      className={`h-full min-w-1.5 ${markPress}`}
      style={{ width: `${(hit.damage / most) * longestShare * 100}%`, ...markStyle(hit.attacker, ko ? 'ko' : 'hit') }}
      {...mark([ko ? clipOfKo(story, ko) : clipOfHit(hit)])}
    >
      <MarkText>{hit.code}</MarkText>
    </button>
  )
}

type RowProps = { own: TeamDamage; most: number; story: MatchStory }

function Row({ own, most, story }: RowProps) {
  const { player, damage, moves, kos } = own

  return (
    <div className="grid grid-cols-[10.5rem_3.5rem_minmax(0,1fr)] items-center gap-x-4 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-y-2">
      <PlayerName player={player.player} />
      <span
        className={`text-right text-2xl leading-none font-bold tracking-tight tabular-nums ${damage === most ? 'text-strong' : 'text-soft'}`}
      >
        {formatDamage(damage)}
      </span>
      <div
        role="toolbar"
        tabIndex={-1}
        aria-label={`${player.player.name}, team damage`}
        onKeyDown={walkMarks}
        className="flex h-7 min-w-0 gap-0.5 outline-none max-sm:col-span-2"
      >
        {moves.map((move, index) => (
          <MoveMark key={move.hit.timeMs} move={move} most={most} story={story} isTabStop={index === 0} />
        ))}
        {kos.length > 0 ? (
          <span className={`self-center pl-1.5 text-strong ${smallCaps}`}>
            {kos.length > 1 ? `${kos.length} KOs` : 'KO'}
          </span>
        ) : null}
      </div>
    </div>
  )
}

type TeamDamageSectionProps = { story: MatchStory; players: MatchPlayer[]; replay: MatchReplay | null }

// what teammates did to each other, a mark for every move that hit one
export function TeamDamageSection({ story, players, replay }: TeamDamageSectionProps) {
  const read = useMemo(() => readTeamDamage(players, story, replay?.teamHits ?? []), [players, story, replay])
  const most = Math.max(0, ...read.map(({ damage }) => damage))

  return (
    <StatSection
      id="team-damage"
      title="Team damage"
      side={<span className="text-[0.8125rem] text-soft">not part of anyone’s damage above</span>}
    >
      {Math.round(most) === 0 ? (
        <p className="text-soft">Nobody hit their teammate</p>
      ) : (
        <div className="grid gap-x-14 gap-y-8 xl:grid-cols-2">
          {story.sides.map(({ side }) => (
            <div key={side} className="grid min-w-0 content-start gap-y-4">
              {read
                .filter(({ player }) => player.player.side === side)
                .map((own) => (
                  <Row key={own.player.slot} own={own} most={most} story={story} />
                ))}
            </div>
          ))}
        </div>
      )}
    </StatSection>
  )
}
