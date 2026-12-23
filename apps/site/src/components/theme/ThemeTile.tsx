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
  'flex h-11 min-w-0 cursor-pointer items-center gap-2.5 rounded-control whitespace-nowrap px-3 text-left text-sm font-semibold ring-inset transition-shadow'

// in the theme's own colours, so the name is the preview
export function ThemeTile({ label, tokens, isSelected, onSelect, onPreview, onPreviewEnd }: ThemeTileProps) {
  const ringStyle = isSelected ? 'ring-2 ring-strong' : 'ring-1 ring-line hover:ring-soft/60'

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onSelect}
      onMouseEnter={onPreview}
      onMouseLeave={onPreviewEnd}
      className={`${themeTileStyle} ${ringStyle}`}
      style={{ backgroundColor: tokens.ink, color: tokens.strong }}
    >
      <span className="size-4 shrink-0 rounded-sm" style={{ backgroundColor: tokens.primary }} aria-hidden="true" />
      <span className="truncate">{label}</span>
    </button>
  )
}
