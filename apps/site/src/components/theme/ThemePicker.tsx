import { Plus } from 'lucide-react'
import { ThemeEditor } from './ThemeEditor'
import { ThemeTile, themeTileStyle } from './ThemeTile'
import { themePresets, tokensFromColours } from './theme-palettes'
import { maximumSavedThemes } from './theme-storage'
import { usePreview, useThemes } from './use-themes'

type ThemePickerProps = { tilesStyle?: string }

export function ThemePicker({ tilesStyle = 'grid-cols-2' }: ThemePickerProps) {
  const { activeId, savedThemes, activate, createTheme, updateTheme, deleteTheme } = useThemes()
  const { preview, endPreview } = usePreview()
  const selectedSaved = savedThemes.find((theme) => theme.id === activeId)
  const defaultTokens = themePresets[0].tokens
  const savedPresets = savedThemes.map(({ id, name, colours }) => ({
    id,
    label: name || 'Untitled',
    tokens: tokensFromColours(colours),
  }))

  return (
    <div>
      <div className={`grid gap-2.5 ${tilesStyle}`}>
        {[...themePresets, ...savedPresets].map(({ id, label, tokens }) => (
          <ThemeTile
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
            onClick={createTheme}
            className={`${themeTileStyle} items-center justify-center gap-2 text-soft ring-1 ring-line transition-colors ring-inset hover:text-strong hover:ring-soft/60`}
          >
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            New theme
          </button>
        )}
      </div>
      {selectedSaved && (
        <ThemeEditor
          key={selectedSaved.id}
          theme={selectedSaved}
          onChange={updateTheme}
          onDelete={() => deleteTheme(selectedSaved.id, defaultTokens)}
        />
      )}
    </div>
  )
}
