import type { MarkLook } from './mark-look'
import { markStyle } from './mark-look'

export type KeyMark = { look: MarkLook; label: string; isHalf?: boolean }

// what a figure's marks mean
export function MarkKey({ slot, marks }: { slot: number; marks: KeyMark[] }) {
  return (
    <span className="flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-soft">
      {marks.map(({ look, label, isHalf = false }) => (
        <span key={label} className="flex items-center gap-2">
          <span className="flex h-3.5 w-5 items-end">
            <span className={`w-full ${isHalf ? 'h-1/2' : 'h-full'}`} style={markStyle(slot, look)} />
          </span>
          {label}
        </span>
      ))}
    </span>
  )
}
