import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import type { LegendStats } from './stats-data'

export type LegendColumnProps = {
  legend: LegendStats
  text: string
  // 0 to 1, against the biggest in the chart
  size: number
  isSelected: boolean
}

function Portrait({ legend, isSelected }: { legend: LegendStats; isSelected: boolean }) {
  return (
    <img
      src={legendAvatarUrl(legend.key)}
      alt=""
      loading="lazy"
      className={`block aspect-square w-full rounded-md bg-raised object-cover object-top transition-[filter] group-hover:brightness-115 ${isSelected ? 'ring-2 ring-primary' : ''}`}
    />
  )
}

function Name({ children }: { children: ReactNode }) {
  return <span className="block w-full truncate text-center text-xs leading-4 font-semibold text-text">{children}</span>
}

function Value({ children }: { children: ReactNode }) {
  return <span className="numeric text-xs leading-4 font-bold text-soft group-hover:text-strong">{children}</span>
}

const barStyle = 'block w-3/5 transition-[height,filter] duration-200 ease-out group-hover:brightness-125'

export function PickColumn({ legend, text, size, isSelected }: LegendColumnProps) {
  return (
    <span className="flex h-full flex-col items-center">
      {/* the margin, not justify-end, so a row that is still clipped spills down and not over the row above */}
      <span className="mt-auto">
        <Value>{text}</Value>
      </span>
      <span className={`${barStyle} mt-0.5 rounded-t-sm bg-primary/65`} style={{ height: `${size * 5}rem` }} />
      <Portrait legend={legend} isSelected={isSelected} />
      <span className="mt-1 w-full">
        <Name>{legend.name}</Name>
      </span>
    </span>
  )
}

// the portraits stand on one line, with rises above it and falls below
export function RiseColumn({ legend, text, size, isSelected }: LegendColumnProps) {
  return (
    <span className="flex h-full flex-col items-center [--tallest-bar:4rem] max-sm:[--tallest-bar:2.5rem]">
      <span className="flex h-[calc(var(--tallest-bar)+1.25rem)] w-full flex-col items-center justify-end">
        <Value>{text}</Value>
        <span
          className={`${barStyle} mt-0.5 shrink-0 rounded-t-sm bg-emerald-500/80`}
          style={{ height: `calc(${size} * var(--tallest-bar))` }}
        />
      </span>
      <Portrait legend={legend} isSelected={isSelected} />
      <span className="mt-1 w-full">
        <Name>{legend.name}</Name>
      </span>
    </span>
  )
}

export function FallColumn({ legend, text, size, isSelected }: LegendColumnProps) {
  return (
    <span className="flex h-full flex-col items-center [--tallest-bar:4rem] max-sm:[--tallest-bar:2.5rem]">
      <span className="flex h-[calc(var(--tallest-bar)+1.25rem)] w-full flex-col justify-end pb-1">
        <Name>{legend.name}</Name>
      </span>
      <Portrait legend={legend} isSelected={isSelected} />
      <span
        className={`${barStyle} mb-0.5 rounded-b-sm bg-red-500/75`}
        style={{ height: `calc(${size} * var(--tallest-bar))` }}
      />
      <Value>{text}</Value>
    </span>
  )
}
