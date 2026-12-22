import { useMemo } from 'react'
import { LegendMark } from '../../LegendMark'
import type { MatchPlayer } from '../../match-players'
import { clipOfOpening } from '../clips/clip'
import type { MatchStory, StorySide } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { DamageBar } from './DamageBar'
import type { MatchNumbers, PlayerNumbers } from './match-numbers'
import { hasTeamDamage, readMatchNumbers } from './match-numbers'
import { Figure, KosFigure, OpeningsFigure } from './NumberFigures'
import { sectionRoom } from './StatSection'
import { TeamHits } from './TeamHits'

// a player's block: the face, the name over the bar, and the figures beside them. on a phone the figures go under
// the name and the bar has the whole width
const block =
  'grid grid-cols-[2.75rem_minmax(0,1fr)_14.5rem] items-center gap-x-3.5 gap-y-1 max-sm:grid-cols-[2.75rem_minmax(0,1fr)] max-sm:gap-x-3'

// what a block's width holds beside the bar: the face, the figures, the gaps and the bar's own number
const barRoom = '[--bar-room:3.75rem] sm:[--bar-room:22.75rem]'

type PlayerProps = { matchPlayer: MatchPlayer; numbers: PlayerNumbers; match: MatchNumbers; story: MatchStory }

function Player({ matchPlayer: { player }, numbers, match, story }: PlayerProps) {
  const { most } = match
  const { kos, openings, accuracy, team } = numbers
  const clips = useMemo(() => openings.map((opening) => clipOfOpening(story, opening)), [openings, story])

  return (
    <div className={`@container ${barRoom}`}>
      <div className={block}>
        <LegendMark player={player} slot={player.slot} className="row-span-2 size-11 rounded-md" isDecorative />
        <span className="flex min-w-0 items-center gap-x-3">
          <span className="min-w-0 truncate leading-tight font-bold text-strong">{player.name}</span>
          <KosFigure name={player.name} kos={kos} story={story} />
        </span>
        <span className={`flex gap-x-5 max-sm:gap-x-4 ${match.hasTeamDamage ? '' : 'sm:row-span-2'}`}>
          <OpeningsFigure clips={clips} isMost={openings.length === most.openings} className="sm:w-[6.25rem]" />
          <Figure isMost={accuracy === most.accuracy} word="accuracy">
            {Math.round(accuracy * 100)}%
          </Figure>
        </span>
        <DamageBar
          name={player.name}
          numbers={numbers}
          clips={clips}
          most={most.damage}
          className="max-sm:col-span-2"
        />
        {hasTeamDamage(team) ? (
          <TeamHits name={player.name} team={team} most={most.damage} story={story} className="max-sm:col-span-2" />
        ) : null}
      </div>
    </div>
  )
}

function isIn(side: StorySide, slot: number): boolean {
  return side.players.some((player) => player.slot === slot)
}

type NumbersSectionProps = { story: MatchStory; players: MatchPlayer[]; replay: MatchReplay | null }

// who did what, a block for each player and the teams side by side. there is no heading, as the first thing under the
// replay needs none
export function NumbersSection({ story, players, replay }: NumbersSectionProps) {
  const match = useMemo(() => readMatchNumbers(players, story, replay?.teamHits), [players, story, replay])

  return (
    <section aria-label="The match in numbers" data-title="the numbers" className={sectionRoom}>
      <div className="grid gap-x-14 gap-y-6 xl:grid-cols-2">
        {story.sides.map((side) => (
          <div key={side.side} className="grid min-w-0 content-start gap-y-6">
            {match.rows
              .filter(({ matchPlayer }) => isIn(side, matchPlayer.slot))
              .map(({ matchPlayer, numbers }) => (
                <Player
                  key={matchPlayer.slot}
                  matchPlayer={matchPlayer}
                  numbers={numbers}
                  match={match}
                  story={story}
                />
              ))}
          </div>
        ))}
      </div>
    </section>
  )
}
