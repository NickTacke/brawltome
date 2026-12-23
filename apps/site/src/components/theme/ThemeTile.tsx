import { Pencil } from 'lucide-react'
import type { ThemeTokens } from './theme-palettes'
import { useHoverPreview } from './use-hover-preview'

type ThemeTileProps = {
  label: string
  tokens: ThemeTokens
  isSelected: boolean
  onSelect: () => void
  onPreview: () => void
  onPreviewEnd: () => void
  // only for a theme the visitor made
  onEdit?: () => void
}

export const themeTileStyle =
  'relative flex h-[5.5rem] w-full min-w-0 cursor-pointer overflow-hidden rounded-control text-left text-sm font-semibold whitespace-nowrap'

const ringBase = 'pointer-events-none absolute inset-0 rounded-control ring-inset transition-shadow'

// a corner of the site in the theme: its sidebar, a heading, a line of text, a link and a button
export function ThemeTile({ label, tokens, isSelected, onSelect, onPreview, onPreviewEnd, onEdit }: ThemeTileProps) {
  const hover = useHoverPreview(onPreview, onPreviewEnd)
  const ringStyle = isSelected ? 'ring-2 ring-strong' : 'ring-1 ring-line group-hover:ring-soft/60'

  return (
    <div className="group relative min-w-0" {...hover}>
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={onSelect}
        className={themeTileStyle}
        style={{ backgroundColor: tokens.ink, color: tokens.strong }}
      >
        <span
          className="w-3 shrink-0 border-r"
          style={{ backgroundColor: tokens.rail, borderColor: tokens.line }}
          aria-hidden="true"
        />
        <span className="flex min-w-0 flex-1 flex-col justify-between px-3 py-2.5">
          <span className={`truncate text-base leading-tight font-bold ${onEdit ? 'pr-7' : ''}`}>{label}</span>
          <span className="flex items-center gap-2 text-xs" aria-hidden="true">
            <span style={{ color: tokens.soft }}>Text</span>
            <span style={{ color: tokens.primary }}>Link</span>
            <span
              className="ml-auto rounded-sm px-1.5 py-0.5"
              style={{ backgroundColor: tokens.raised, color: tokens.strong }}
            >
              Button
            </span>
          </span>
        </span>
        <span className={`${ringBase} ${ringStyle}`} aria-hidden="true" />
      </button>
      {onEdit && (
        <button
          type="button"
          aria-label={`Edit ${label}`}
          onClick={onEdit}
          className="absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-md transition-colors hover:bg-white/[0.12]"
          style={{ color: tokens.soft }}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
