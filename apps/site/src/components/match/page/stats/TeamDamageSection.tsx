import { useMemo } from 'react'
import { formatDamage, momentClock } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import { clipOfHit, clipOfKo } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory, StoryHit } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import type { TeamHit } from '../replay/team-hits'
import { markPress } from './mark-look'
import { PlayerName } from './PlayerName'
import { StatSection } from './StatSection'
import type { TeamDamage, TeamMove } from './team-damage'
import { readTeamDamage } from './team-damage'

function chipOf({ code, damage }: TeamHit): StoryHit {
  return { code, weapon: '', damage, offsetMs: 0, isTrue: false }
}

type MoveMarkProps = { move: TeamMove; story: MatchStory; isTabStop: boolean }

function MoveMark({ move, story, isTabStop }: MoveMarkProps) {
  const mark = useClipMarks()
  const { hit, ko } = move

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(hit.timeMs)}, ${hit.code} for ${formatDamage(hit.damage)}${ko ? ', KO' : ''}`}
      className={`flex items-center gap-1.5 max-lg:min-h-11 ${markPress}`}
      {...mark([ko ? clipOfKo(story, ko) : clipOfHit(hit)])}
    >
      <MoveChips hits={[chipOf(hit)]} attacker={hit.attacker} look="plain" />
      {ko ? <span className="mr-1 text-sm font-bold text-strong">KO</span> : null}
    </button>
  )
}

function Row({ own, story }: { own: TeamDamage; story: MatchStory }) {
  const { player, damage, moves } = own

  return (
    <div className="grid grid-cols-[10.5rem_3rem_minmax(0,1fr)] items-center gap-x-4 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-y-1">
      <PlayerName player={player.player} />
      <span className="text-right text-2xl leading-none font-bold tracking-tight text-strong tabular-nums">
        {formatDamage(damage)}
      </span>
      <div
        role="toolbar"
        tabIndex={-1}
        aria-label={`${player.player.name}, team damage`}
        onKeyDown={walkMarks}
        className="flex min-w-0 flex-wrap gap-x-1 gap-y-1 outline-none max-sm:col-span-2 max-lg:gap-y-0"
      >
        {moves.map((move, index) => (
          <MoveMark key={move.hit.timeMs} move={move} story={story} isTabStop={index === 0} />
        ))}
      </div>
    </div>
  )
}

type TeamDamageSectionProps = { story: MatchStory; players: MatchPlayer[]; replay: MatchReplay | null }

// what teammates did to each other, a line for each player who hit one and the teams side by side
export function TeamDamageSection({ story, players, replay }: TeamDamageSectionProps) {
  const read = useMemo(() => readTeamDamage(players, story, replay?.teamHits ?? []), [players, story, replay])
  const dealt = read.filter(({ damage }) => Math.round(damage) > 0)

  return (
    <StatSection id="team-damage" title="Team damage">
      {dealt.length === 0 ? <p className="text-soft">Nobody hit their teammate</p> : null}
      <div className="grid gap-x-14 gap-y-4 xl:grid-cols-2">
        {story.sides.map(({ side, players: team }) => (
          <div key={side} className="grid min-w-0 content-start gap-y-4">
            {dealt
              .filter((own) => team.some(({ slot }) => slot === own.player.slot))
              .map((own) => (
                <Row key={own.player.slot} own={own} story={story} />
              ))}
          </div>
        ))}
      </div>
    </StatSection>
  )
}
