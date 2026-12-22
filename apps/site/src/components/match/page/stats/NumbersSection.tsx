import { useMemo } from 'react'
import { statLabel } from '../../../player/player-styles'
import { LegendMark } from '../../LegendMark'
import type { MatchPlayer } from '../../match-players'
import type { MatchStory, StorySide } from '../match-story'
import type { MatchNumbers, PlayerNumbers } from './match-numbers'
import { readMatchNumbers } from './match-numbers'
import { AccuracyFigure, BestFigure, DamageBar, KosFigure, OpeningsFigure } from './NumberFigures'
import { sectionRoom } from './StatSection'

const columns =
  'sm:grid-cols-[minmax(0,1fr)_2.25rem_4.5rem_4.75rem_minmax(0,1.4fr)] sm:items-end sm:gap-x-5 xl:max-2xl:gap-x-4 2xl:grid-cols-[minmax(0,1.05fr)_2.25rem_4.5rem_4.75rem_minmax(0,1fr)]'

const labels = ['Damage', 'KOs', 'Openings', 'Accuracy', 'Best string']

type RowProps = { matchPlayer: MatchPlayer; numbers: PlayerNumbers; most: MatchNumbers['most']; story: MatchStory }

function Row({ matchPlayer: { player }, numbers, most, story }: RowProps) {
  return (
    <div className={`grid gap-x-3 gap-y-3 max-sm:grid-cols-3 ${columns}`}>
      <div className="flex min-w-0 items-end gap-3 max-sm:col-span-3">
        <LegendMark player={player} slot={player.slot} className="size-11 rounded-md" isDecorative />
        <span className="min-w-0 flex-1">
          <span className="block truncate leading-tight font-bold text-strong">{player.name}</span>
          <DamageBar numbers={numbers} most={most.damage} />
        </span>
      </div>
      <KosFigure numbers={numbers} most={most.kos} story={story} />
      <OpeningsFigure numbers={numbers} most={most.openings} story={story} />
      <AccuracyFigure numbers={numbers} most={most.accuracy} />
      <BestFigure numbers={numbers} most={most.best} story={story} />
    </div>
  )
}

type TeamProps = { rows: MatchNumbers['rows']; most: MatchNumbers['most']; story: MatchStory }

function Team({ rows, most, story }: TeamProps) {
  return (
    <div className="grid min-w-0 content-start gap-y-4 max-sm:gap-y-7">
      <div className={`grid max-sm:hidden ${columns} ${statLabel}`} aria-hidden="true">
        {labels.map((label) => (
          <span key={label} className="first:pl-14">
            {label}
          </span>
        ))}
      </div>
      {rows.map(({ matchPlayer, numbers }) => (
        <Row key={matchPlayer.slot} matchPlayer={matchPlayer} numbers={numbers} most={most} story={story} />
      ))}
    </div>
  )
}

function isIn(side: StorySide, slot: number): boolean {
  return side.players.some((player) => player.slot === slot)
}

type NumbersSectionProps = { story: MatchStory; players: MatchPlayer[] }

// the match in a few numbers, a row for each player and the teams side by side. there is no heading, as the first
// thing under the replay needs none
export function NumbersSection({ story, players }: NumbersSectionProps) {
  const { rows, most } = useMemo(() => readMatchNumbers(players, story), [players, story])

  return (
    <section aria-label="The match in numbers" data-title="the numbers" className={sectionRoom}>
      <div className="grid gap-x-14 gap-y-7 xl:grid-cols-2">
        {story.sides.map((side) => (
          <Team
            key={side.side}
            rows={rows.filter(({ matchPlayer }) => isIn(side, matchPlayer.slot))}
            most={most}
            story={story}
          />
        ))}
      </div>
    </section>
  )
}
