import type { ThemeTokens } from './theme-palettes'

type ThemeTileProps = {
  label: string
  tokens: ThemeTokens
  isSelected: boolean
  onSelect: () => void
  onPreview: () => void
  onPreviewEnd: () => void
}

export const themeTileStyle =
  'relative flex h-11 min-w-0 cursor-pointer items-center gap-2.5 overflow-hidden rounded-control px-3 text-left text-sm font-semibold whitespace-nowrap'

const ringBase = 'pointer-events-none absolute inset-0 rounded-control ring-inset transition-shadow'

// the theme's own page and text, with its accent beside the name
export function ThemeTile({ label, tokens, isSelected, onSelect, onPreview, onPreviewEnd }: ThemeTileProps) {
  const ringStyle = isSelected ? 'ring-2 ring-strong' : 'ring-1 ring-line group-hover:ring-soft/60'

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onSelect}
      onMouseEnter={onPreview}
      onMouseLeave={onPreviewEnd}
      className={`group ${themeTileStyle}`}
      style={{ backgroundColor: tokens.ink, color: tokens.strong }}
    >
      <span
        className="size-3.5 shrink-0 rounded-[0.1875rem]"
        style={{ backgroundColor: tokens.primary }}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className={`${ringBase} ${ringStyle}`} aria-hidden="true" />
    </button>
  )
}
