import { ThemeTile } from './ThemeTile'
import { themePresets, tokensFromColours } from './theme-palettes'
import type { SavedTheme } from './theme-storage'
import { usePreview, useThemes } from './use-themes'

// every theme there is to pick, the presets first. the tiles lay out in whatever holds them
export function ThemeTiles({ onEdit }: { onEdit: (theme: SavedTheme) => void }) {
  const { activeId, savedThemes, activate } = useThemes()
  const { preview, endPreview } = usePreview()

  const madeTiles = savedThemes.map((theme) => ({
    id: theme.id,
    label: theme.name || 'Untitled',
    tokens: tokensFromColours(theme.colours),
    edit: () => onEdit(theme),
  }))

  const presetTiles = themePresets.map((preset) => ({ ...preset, edit: undefined }))

  return [...presetTiles, ...madeTiles].map(({ id, label, tokens, edit }) => (
    <ThemeTile
      key={id}
      label={label}
      tokens={tokens}
      isSelected={activeId === id}
      onSelect={() => activate(id, tokens)}
      onPreview={() => preview(tokens)}
      onPreviewEnd={endPreview}
      onEdit={edit}
    />
  ))
}
