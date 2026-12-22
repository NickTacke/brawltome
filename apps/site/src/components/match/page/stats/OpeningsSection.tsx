import { useMemo } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import type { MatchStory } from '../match-story'
import { CauseRow } from './CauseRow'
import type { KeyMark } from './MarkKey'
import { MarkKey } from './MarkKey'
import type { OpeningLedger } from './opening-ledger'
import { readOpeningLedger } from './opening-ledger'
import { StatSection } from './StatSection'

const keyMarks: KeyMark[] = [
  { look: 'hit', label: 'as wide as its damage' },
  { look: 'ko', label: 'took the stock' },
]

type TotalProps = { players: MatchPlayer[]; count: number; damage: number; way: string; isMore: boolean }

function Total({ players, count, damage, way, isMore }: TotalProps) {
  return (
    <div className="flex items-center gap-3">
      {players.map(({ player, slot }) => (
        <LegendMark key={slot} player={player} slot={slot} className="size-10 rounded-md" />
      ))}
      <span>
        <span
          className={`block text-2xl leading-tight font-bold tracking-tight tabular-nums ${isMore ? 'text-strong' : 'text-soft'}`}
        >
          {count} {way}
        </span>
        <span className="block text-[0.8125rem] leading-tight text-soft tabular-nums">
          {formatDamage(damage)} damage
        </span>
      </span>
    </div>
  )
}

type TotalsProps = { ledger: OpeningLedger; picked: MatchPlayer; enemies: MatchPlayer[] }

function Totals({ ledger, picked, enemies }: TotalsProps) {
  const [onlyEnemy, ...otherEnemies] = enemies
  const lostInRows = ledger.rows.reduce((total, row) => total + row.damageLost, 0)
  // the replay rounds each hit, so the match's own total is shown wherever it has the same one
  const damageWon = picked.player.damageDealt
  const damageLost = onlyEnemy && otherEnemies.length === 0 ? onlyEnemy.player.damageDealt : lostInRows
  const isWonMore = ledger.won >= ledger.lost

  return (
    <div className="mb-8 flex flex-wrap gap-x-12 gap-y-4">
      <Total players={[picked]} count={ledger.won} damage={damageWon} way="won" isMore={isWonMore} />
      <Total players={enemies} count={ledger.lost} damage={damageLost} way="lost" isMore={!isWonMore} />
    </div>
  )
}

type OpeningsSectionProps = { story: MatchStory; players: MatchPlayer[]; picked: MatchPlayer }

// who won neutral and how, by the way each opening began
export function OpeningsSection({ story, players, picked }: OpeningsSectionProps) {
  const { slot, player, insight } = picked

  const ledger = useMemo(() => readOpeningLedger(story.openings, insight.neutral.causes, slot), [story, insight, slot])

  if (ledger.rows.length === 0) {
    return (
      <StatSection id="neutral" title="Openings">
        <p className="text-soft">No openings either way</p>
      </StatSection>
    )
  }

  const enemies = players.filter((other) => other.player.side !== player.side)

  return (
    <StatSection id="neutral" title="Openings" side={<MarkKey slot={slot} marks={keyMarks} />}>
      <Totals ledger={ledger} picked={picked} enemies={enemies} />
      <div className="gap-x-14 xl:columns-2">
        {ledger.rows.map((row) => (
          <div key={row.cause} className="break-inside-avoid pb-6">
            <CauseRow row={row} longest={ledger.longestDamage} story={story} />
          </div>
        ))}
      </div>
    </StatSection>
  )
}
