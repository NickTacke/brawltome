import { useMemo } from 'react'
import { statLabel } from '../../../player/player-styles'
import type { MatchPlayer } from '../../match-players'
import { startsNewSide } from '../../match-players'
import type { MatchStory } from '../match-story'
import type { MatchNumbers, PlayerNumbers } from './match-numbers'
import { readMatchNumbers } from './match-numbers'
import { AccuracyFigure, BestFigure, DamageFigure, KosFigure, OpeningsFigure } from './NumberFigures'
import { PlayerName } from './PlayerName'
import { pageSides } from './page-sides'

const columns =
  'lg:grid-cols-[10.5rem_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.7fr)] lg:gap-x-10 max-xl:lg:gap-x-6'

const labels = ['Damage', 'KOs', 'Openings', 'Accuracy', 'Best string']

type RowProps = { matchPlayer: MatchPlayer; numbers: PlayerNumbers; most: MatchNumbers['most']; story: MatchStory }

function Row({ matchPlayer, numbers, most, story }: RowProps) {
  return (
    <div className={`grid grid-cols-4 gap-x-4 gap-y-4 ${columns}`}>
      <div className="max-lg:col-span-4 lg:pt-0.5">
        <PlayerName player={matchPlayer.player} isLarge />
      </div>
      <DamageFigure numbers={numbers} most={most.damage} />
      <KosFigure numbers={numbers} most={most.kos} story={story} />
      <OpeningsFigure numbers={numbers} most={most.openings} />
      <AccuracyFigure numbers={numbers} most={most.accuracy} />
      <BestFigure numbers={numbers} most={most.best} story={story} />
    </div>
  )
}

// teammates stand closer to each other than to the other team
function spaceOver(players: MatchPlayer[], index: number): string {
  if (index === 0) {
    return ''
  }

  return startsNewSide(players, index) ? 'mt-7 border-t border-line/50 pt-7' : 'mt-8'
}

type NumbersSectionProps = { story: MatchStory; players: MatchPlayer[] }

// the match in a few numbers, a row for each player. there is no heading, as the first thing under the replay needs
// none
export function NumbersSection({ story, players }: NumbersSectionProps) {
  const { rows, most } = useMemo(() => readMatchNumbers(players, story), [players, story])

  return (
    <section
      aria-label="The match in numbers"
      data-title="the numbers"
      className={`border-t border-line/50 pt-10 pb-13 max-lg:pt-8 max-lg:pb-10 ${pageSides}`}
    >
      <div className={`mb-4 grid max-lg:hidden ${columns} ${statLabel}`} aria-hidden="true">
        <span />
        {labels.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      {rows.map(({ matchPlayer, numbers }, index) => (
        <div key={matchPlayer.slot} className={spaceOver(players, index)}>
          <Row matchPlayer={matchPlayer} numbers={numbers} most={most} story={story} />
        </div>
      ))}
    </section>
  )
}
