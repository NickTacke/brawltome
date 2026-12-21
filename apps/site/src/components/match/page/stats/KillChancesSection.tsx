import { useMemo } from 'react'
import { smallCaps } from '../../../player/player-styles'
import { LegendMark } from '../../LegendMark'
import type { MatchPlayer } from '../../match-players'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { chanceCountOf, earlyKosOf, killDamage, readKillChances } from './kill-chances'
import type { RangeRow } from './kill-range'
import { rangeEndOf, readRangeRows } from './kill-range'
import type { KeyMark } from './MarkKey'
import { MarkKey } from './MarkKey'
import { StatSection } from './StatSection'
import { StockRange } from './StockRange'

const keyMarks: KeyMark[] = [
  { look: 'ko', label: 'took the stock' },
  { look: 'lived', label: 'lived' },
  { look: 'hit', label: `before ${killDamage}` },
]

const teamKeyMarks: KeyMark[] = [...keyMarks, { look: 'hit', label: 'by a teammate', isHalf: true }]

type TallyProps = { story: MatchStory; player: MatchPlayer }

// how many of the chances a player got they took the stock with
function Tally({ story, player }: TallyProps) {
  const count = chanceCountOf(readKillChances(story).filter(({ opening }) => opening.attacker === player.slot))
  const early = earlyKosOf(story, player.slot)

  return (
    <div className="flex min-w-0 items-center gap-3">
      <LegendMark player={player.player} slot={player.slot} className="size-10 rounded-md" isDecorative />
      <span className="min-w-0">
        <span className="block truncate text-sm leading-tight font-bold text-text">{player.player.name}</span>
        <span className="block text-2xl leading-tight font-bold tracking-tight text-strong tabular-nums">
          {count.taken} <span className="text-soft">of {count.chances}</span>
          {early > 0 ? (
            <span className="ml-2.5 text-[0.8125rem] font-normal tracking-normal text-soft">
              + {early} from under {killDamage}
            </span>
          ) : null}
        </span>
      </span>
    </div>
  )
}

// where kill range begins, through every row under it
function RangeLine({ end }: { end: number }) {
  return (
    <div className="pointer-events-none absolute top-0 right-16 bottom-0 left-10">
      <span className="absolute inset-y-0 w-px bg-strong/60" style={{ left: `${(killDamage / end) * 100}%` }}>
        <span className={`absolute top-0 left-2 whitespace-nowrap text-soft tabular-nums ${smallCaps}`}>
          {killDamage}+
        </span>
      </span>
    </div>
  )
}

type TeamChancesProps = { side: number; story: MatchStory; players: MatchPlayer[]; rows: RangeRow[]; end: number }

// a team over the stocks it was hitting
function TeamChances({ side, story, players, rows, end }: TeamChancesProps) {
  const own = players.filter(({ player }) => player.side === side)
  const enemies = players.filter(({ player }) => player.side !== side)

  return (
    <div className="min-w-0">
      <div className="mb-5 flex flex-wrap gap-x-10 gap-y-3">
        {own.map((player) => (
          <Tally key={player.slot} story={story} player={player} />
        ))}
      </div>
      <div className="relative pt-5 pr-16">
        <RangeLine end={end} />
        {enemies.flatMap(({ slot, player }) =>
          rows
            .filter((row) => row.slot === slot)
            .map((row) => <StockRange key={row.key} row={row} end={end} player={player} />),
        )}
      </div>
    </div>
  )
}

type KillChancesSectionProps = { story: MatchStory; players: MatchPlayer[]; replay: MatchReplay | null }

// which openings on someone past kill range took the stock
export function KillChancesSection({ story, players, replay }: KillChancesSectionProps) {
  const rows = useMemo(() => readRangeRows(players, story, replay?.teamHits ?? []), [players, story, replay])
  const end = rangeEndOf(rows)

  return (
    <StatSection
      id="kill-chances"
      title="Kill chances taken"
      side={<MarkKey slot={players[0]?.slot ?? 1} marks={players.length > 2 ? teamKeyMarks : keyMarks} />}
    >
      <div className="grid gap-x-14 gap-y-12 xl:grid-cols-2">
        {story.sides.map(({ side }) => (
          <TeamChances key={side} side={side} story={story} players={players} rows={rows} end={end} />
        ))}
      </div>
    </StatSection>
  )
}
