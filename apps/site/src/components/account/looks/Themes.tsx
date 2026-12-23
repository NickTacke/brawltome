import { Plus } from 'lucide-react'
import { ThemeEditor } from '../../theme/ThemeEditor'
import type { ThemeTokens } from '../../theme/theme-palettes'
import { themePresets, tokensFromColours } from '../../theme/theme-palettes'
import { maximumSavedThemes } from '../../theme/theme-storage'
import { usePreview, useThemes } from '../../theme/use-themes'

type SwatchProps = {
  label: string
  tokens: ThemeTokens
  isSelected: boolean
  onSelect: () => void
  onPreview: () => void
  onPreviewEnd: () => void
}

// the theme's own page, text and accent, so its name is the preview
function Swatch({ label, tokens, isSelected, onSelect, onPreview, onPreviewEnd }: SwatchProps) {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onSelect}
      onMouseEnter={onPreview}
      onMouseLeave={onPreviewEnd}
      className={`flex h-15 min-w-0 flex-col justify-between rounded-lg p-2.5 text-left text-[0.8125rem] font-semibold ring-1 ring-inset transition-shadow ${isSelected ? 'ring-2 ring-strong' : 'ring-line hover:ring-soft/60'}`}
      style={{ backgroundColor: tokens.ink, color: tokens.strong }}
    >
      <span className="w-full truncate leading-tight">{label}</span>
      <span className="flex gap-1" aria-hidden="true">
        {[tokens.primary, tokens.soft, tokens.raised].map((colour) => (
          <span key={colour} className="h-2 w-5 rounded-full" style={{ backgroundColor: colour }} />
        ))}
      </span>
    </button>
  )
}

export function Themes({ className = 'grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]' }: { className?: string }) {
  const { activeId, savedThemes, activate, createTheme, updateTheme, deleteTheme } = useThemes()
  const { preview, endPreview } = usePreview()
  const saved = savedThemes.map((theme) => ({
    id: theme.id,
    label: theme.name || 'Untitled',
    tokens: tokensFromColours(theme.colours),
  }))
  const selectedSaved = savedThemes.find((theme) => theme.id === activeId)

  return (
    <div>
      <div className={`grid gap-2 ${className}`}>
        {[...themePresets, ...saved].map(({ id, label, tokens }) => (
          <Swatch
            key={id}
            label={label}
            tokens={tokens}
            isSelected={activeId === id}
            onSelect={() => activate(id, tokens)}
            onPreview={() => preview(tokens)}
            onPreviewEnd={endPreview}
          />
        ))}
        {savedThemes.length < maximumSavedThemes && (
          <button
            type="button"
            aria-label="New theme"
            onClick={createTheme}
            className="flex h-15 items-center justify-center rounded-lg text-soft ring-1 ring-line transition-colors ring-inset hover:text-strong hover:ring-soft/60"
          >
            <Plus className="size-5" aria-hidden="true" />
          </button>
        )}
      </div>
      {selectedSaved && (
        <ThemeEditor
          key={selectedSaved.id}
          theme={selectedSaved}
          onChange={updateTheme}
          onDelete={() => deleteTheme(selectedSaved.id, themePresets[0].tokens)}
        />
      )}
    </div>
  )
}
