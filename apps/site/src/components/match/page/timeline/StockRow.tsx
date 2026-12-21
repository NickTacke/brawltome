import type { Stock, SummaryPlayer } from '@brawltome/contracts'
import type { CSSProperties } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage } from '../../match-format'
import { damageTextColour, slotColour } from '../../match-styles'
import type { StoryKo } from '../match-story'
import { actorColour } from '../replay/actor-colour'
import { shareOf } from './timeline-place'

type StockRowProps = {
  player: SummaryPlayer
  stocks: Stock[]
  kos: StoryKo[]
  durationMs: number
  // four players leave less height for each
  isDense: boolean
}

// how much of a stock is played, from the timeline's own --played
function playedWidth(from: number, to: number): string {
  return `clamp(0%, calc((var(--played) - ${from}) / ${Math.max(to - from, 0.0001)} * 100%), 100%)`
}

type StockLineProps = { stock: Stock; ko: StoryKo | undefined; durationMs: number; colour: string }

// one life as a line that fills as it is played, cut off in the colour of who took it
function StockLine({ stock, ko, durationMs, colour }: StockLineProps) {
  const from = shareOf(stock.startMs, durationMs)
  const to = shareOf(stock.endMs, durationMs)
  const place: CSSProperties = { left: `${from * 100}%`, width: `calc(${(to - from) * 100}% - 3px)` }

  return (
    <span className="absolute inset-y-0" style={place}>
      <span className="absolute inset-x-0 bottom-1.5 h-1.5 overflow-hidden rounded-full">
        <span className="absolute inset-0 opacity-30" style={{ background: colour }} />
        <span className="absolute inset-y-0 left-0" style={{ background: colour, width: playedWidth(from, to) }} />
      </span>
      {ko ? (
        <>
          <span
            className="absolute right-0 bottom-0 h-[1.125rem] w-[3px]"
            style={{ background: actorColour(ko.killer) }}
          />
          <span
            className="absolute right-2 bottom-3.5 text-xs leading-none font-bold tabular-nums"
            style={{ color: damageTextColour(ko.damage) }}
          >
            {formatDamage(ko.damage)}
          </span>
        </>
      ) : null}
    </span>
  )
}

export function StockRow({ player, stocks, kos, durationMs, isDense }: StockRowProps) {
  return (
    <div className={`flex items-end gap-3 ${isDense ? 'h-7' : 'h-9'}`}>
      <LegendMark player={player} slot={player.slot} className="mb-px size-4 rounded" />
      <span className="relative h-full flex-1">
        {stocks.map((stock) => (
          <StockLine
            key={stock.index}
            stock={stock}
            ko={kos.find((ko) => ko.victim === player.slot && ko.timeMs === stock.knockout?.timeMs)}
            durationMs={durationMs}
            colour={slotColour(player.slot)}
          />
        ))}
      </span>
    </div>
  )
}
