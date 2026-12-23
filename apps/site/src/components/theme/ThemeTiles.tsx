import { ThemeTile } from './ThemeTile'
import { themePresets, tokensFromColours } from './theme-palettes'
import { usePreview, useThemes } from './use-themes'

// every theme there is to pick, the presets first. the tiles lay out in whatever holds them
export function ThemeTiles() {
  const { activeId, savedThemes, activate } = useThemes()
  const { preview, endPreview } = usePreview()

  const savedPresets = savedThemes.map(({ id, name, colours }) => ({
    id,
    label: name || 'Untitled',
    tokens: tokensFromColours(colours),
  }))

  return [...themePresets, ...savedPresets].map(({ id, label, tokens }) => (
    <ThemeTile
      key={id}
      label={label}
      tokens={tokens}
      isSelected={activeId === id}
      onSelect={() => activate(id, tokens)}
      onPreview={() => preview(tokens)}
      onPreviewEnd={endPreview}
    />
  ))
}
