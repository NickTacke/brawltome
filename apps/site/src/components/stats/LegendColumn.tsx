import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { legendDisplayName } from '../home/legend-display-name'
import type { LegendStats } from './season-legends'

const barColours = { pick: 'bg-primary/65', rise: 'bg-emerald-500/80', fall: 'bg-red-500/75' }

type LegendColumnProps = {
  legend: LegendStats
  text: string
  barRem: number
  kind: keyof typeof barColours
  isSelected: boolean
}

// a pair of legends goes by the first one's name, the details have both
function shortName(name: string): string {
  return name.split(' & ')[0] ?? name
}

export function LegendColumn({ legend, text, barRem, kind, isSelected }: LegendColumnProps) {
  return (
    <span className="flex h-full flex-col items-center">
      {/* the margin, not justify-end, so a row that is still clipped spills down and not over the row above */}
      <span
        className={`mt-auto flex w-full flex-col items-center justify-end ${kind === 'pick' ? '' : 'sm:h-[6.125rem]'}`}
      >
        <span className="numeric text-xs leading-4 font-bold whitespace-nowrap xl:max-2xl:[word-spacing:-0.08em] xl:max-[89rem]:text-[0.6875rem] text-soft group-hover:text-strong">
          {text}
        </span>
        <span
          className={`mt-0.5 block w-3/5 shrink-0 rounded-t-sm transition-[height,filter] duration-200 ease-out group-hover:brightness-125 ${barColours[kind]}`}
          style={{ height: `${barRem}rem` }}
        />
      </span>
      <img
        src={legendAvatarUrl(legend.legendNameKey)}
        alt=""
        loading="lazy"
        className={`block aspect-square w-full rounded-md bg-raised object-cover object-top transition-[filter] group-hover:brightness-115 ${isSelected ? 'ring-2 ring-primary' : ''}`}
      />
      <span className="mt-1 block w-full truncate text-center text-xs font-semibold text-text xl:max-2xl:text-[0.6875rem]">
        {shortName(legendDisplayName(legend.legendNameKey))}
      </span>
    </span>
  )
}
