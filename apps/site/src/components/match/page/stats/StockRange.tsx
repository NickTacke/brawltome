import type { SummaryPlayer } from '@brawltome/contracts'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour } from '../../match-styles'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import { actorColour } from '../replay/actor-colour'
import type { RangeBlock, RangeLook, RangeRow } from './kill-range'
import type { MarkLook } from './mark-look'
import { markPress, markStyle } from './mark-look'

const looks: Record<RangeLook, MarkLook> = { early: 'hit', lived: 'lived', took: 'ko', team: 'hit' }
const words: Record<RangeLook, string> = { early: '', lived: ', lived', took: ', KO', team: ', by a teammate' }

type BlockProps = { block: RangeBlock; end: number; isTabStop: boolean }

function Block({ block, end, isTabStop }: BlockProps) {
  const mark = useClipMarks()
  const { from, to, look } = block
  const share = (damage: number) => `${(Math.min(damage, end) / end) * 100}%`

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(block.timeMs)}, ${formatDamage(from)} to ${formatDamage(to)}${words[look]}`}
      // a teammate's hit is half as high, as it won nobody anything
      className={`absolute bottom-0 min-w-1 ${look === 'team' ? 'h-1/2' : 'h-full'} ${markPress}`}
      style={{ left: share(from), width: `calc(${share(to - from)} - 2px)`, ...markStyle(block.attacker, looks[look]) }}
      {...mark([block.clip])}
    />
  )
}

// where the stock ended, with a line in the colour of who took it
function End({ row, end }: { row: RangeRow; end: number }) {
  return (
    <span
      className="pointer-events-none absolute inset-y-0 flex items-center gap-1.5 pl-2 text-lg font-bold tabular-nums"
      style={{ left: `${(row.endDamage / end) * 100}%`, color: damageTextColour(row.endDamage) }}
    >
      {row.isUp ? null : (
        <span className="absolute -inset-y-1 left-0 w-[3px]" style={{ background: actorColour(row.killer) }} />
      )}
      {formatDamage(row.endDamage)}
      {row.isUp ? <span className="text-[0.8125rem] font-semibold text-soft">still up</span> : null}
    </span>
  )
}

type StockRangeProps = {
  row: RangeRow
  // the damage at the right end of every row
  end: number
  player: SummaryPlayer
}

// one stock on the damage it went through, up to where it ended
export function StockRange({ row, end, player }: StockRangeProps) {
  return (
    <div className="flex h-10 items-center gap-4">
      <LegendMark player={player} slot={row.slot} className="size-6 rounded" />
      <div
        role="toolbar"
        tabIndex={-1}
        aria-label={`${player.name}, ended at ${formatDamage(row.endDamage)}`}
        onKeyDown={walkMarks}
        className="relative h-6 min-w-0 flex-1 outline-none"
      >
        {row.blocks.map((block, index) => (
          <Block key={`${block.attacker}-${block.timeMs}`} block={block} end={end} isTabStop={index === 0} />
        ))}
        <End row={row} end={end} />
      </div>
    </div>
  )
}
