import type { ReactNode } from 'react'

export const rowLook =
  'flex w-[calc(100%+1rem)] items-center gap-2 -mx-2 rounded-md px-2 text-left transition-colors hover:bg-white/[0.04] @min-[19rem]:gap-3'

// as wide as a figure like +216, so the words beside it start on one line
export const figureWidth = 'w-11 @min-[19rem]:w-12'

type RecentRowProps = { figure: ReactNode; title: string; note: ReactNode; end: ReactNode }

// how it went first, in its colour, so a column of them reads as a run of form
export function RecentRow({ figure, title, note, end }: RecentRowProps) {
  return (
    <>
      <span className={`shrink-0 text-lg font-bold tracking-tight tabular-nums ${figureWidth}`}>{figure}</span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm font-semibold text-strong">{title}</span>
        <span className="numeric mt-0.5 block truncate text-xs text-soft">{note}</span>
      </span>
      <span className="numeric shrink-0 text-right text-sm text-soft">{end}</span>
    </>
  )
}
