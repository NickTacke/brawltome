import { useMemo } from 'react'
import { statLabel } from '../../../player/player-styles'
import type { MatchPlayer } from '../../match-players'
import type { MatchStory, StorySide } from '../match-story'
import type { MatchNumbers, PlayerNumbers } from './match-numbers'
import { readMatchNumbers } from './match-numbers'
import { AccuracyFigure, BestFigure, DamageFigure, KosFigure, OpeningsFigure } from './NumberFigures'
import { PlayerName } from './PlayerName'
import { sectionRoom } from './StatSection'

const columns =
  'sm:grid-cols-[9rem_minmax(0,1fr)_2.25rem_4.5rem_4.75rem_minmax(0,2.8fr)] sm:items-center sm:gap-x-4 xl:max-2xl:grid-cols-[7.5rem_minmax(0,1fr)_2.25rem_4.5rem_4.75rem_minmax(0,3.4fr)] xl:max-2xl:gap-x-3'

const labels = ['Damage', 'KOs', 'Openings', 'Accuracy', 'Best string']

type RowProps = { matchPlayer: MatchPlayer; numbers: PlayerNumbers; most: MatchNumbers['most']; story: MatchStory }

function Row({ matchPlayer, numbers, most, story }: RowProps) {
  return (
    <div
      className={`grid gap-x-3 gap-y-3 max-sm:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1.25fr)_minmax(0,1.2fr)] ${columns}`}
    >
      <div className="min-w-0 max-sm:col-span-4">
        <PlayerName player={matchPlayer.player} />
      </div>
      <DamageFigure numbers={numbers} most={most.damage} />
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
    <div className="grid min-w-0 content-start gap-y-3 max-sm:gap-y-6">
      <div className={`grid max-sm:hidden ${columns} ${statLabel}`} aria-hidden="true">
        <span />
        {labels.map((label) => (
          <span key={label}>{label}</span>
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
