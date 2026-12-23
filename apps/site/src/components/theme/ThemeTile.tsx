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
  'relative flex h-16 min-w-0 cursor-pointer overflow-hidden rounded-control text-left text-sm font-semibold whitespace-nowrap'

const ringBase = 'pointer-events-none absolute inset-0 rounded-control ring-inset transition-shadow'

// the theme's own colours at the size it uses them, its page the most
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
      <span className="min-w-0 flex-1 truncate py-3 pl-3 leading-tight">{label}</span>
      {[tokens.raised, tokens.soft, tokens.primary].map((colour) => (
        <span key={colour} className="w-[9%] shrink-0" style={{ backgroundColor: colour }} aria-hidden="true" />
      ))}
      <span className={`${ringBase} ${ringStyle}`} aria-hidden="true" />
    </button>
  )
}
