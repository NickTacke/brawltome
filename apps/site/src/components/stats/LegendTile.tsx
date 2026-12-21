import { legendAvatarUrl } from '../guild/legend-avatar-url'
import type { Tone } from './board-tone'
import type { LegendStats } from './stats-data'

type LegendTileProps = { legend: LegendStats; tone: Tone; isDimmed?: boolean; isSelected?: boolean }

export function LegendTile({ legend, tone, isDimmed = false, isSelected = false }: LegendTileProps) {
  return (
    <span
      className={`flex size-full flex-col overflow-hidden rounded-md p-[0.125rem] pb-0 transition-[background-color,opacity] duration-200 ${isDimmed ? 'opacity-25' : ''} ${isSelected ? 'ring-2 ring-strong' : ''}`}
      style={{ backgroundColor: tone.frame }}
    >
      <img
        src={legendAvatarUrl(legend.key)}
        alt=""
        className="min-h-0 w-full flex-1 rounded-[0.25rem] bg-raised object-cover object-[50%_20%] transition-[filter] duration-200"
        style={{ filter: `brightness(${tone.brightness})` }}
      />
      <span className="numeric block h-[0.9375rem] text-center text-[0.6875rem] leading-[0.9375rem] font-bold text-strong">
        {tone.value}
      </span>
    </span>
  )
}
