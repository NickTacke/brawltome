import { Plus } from 'lucide-react'
import { SelectedThemeEditor } from './ThemeEditor'
import { themeTileStyle } from './ThemeTile'
import { ThemeTiles } from './ThemeTiles'
import { maximumSavedThemes } from './theme-storage'
import { useThemes } from './use-themes'

// the whole of choosing a theme in one small box, for the footer's menu
export function ThemePicker() {
  const { savedThemes, createTheme } = useThemes()

  return (
    <div>
      <div className="grid grid-cols-2 gap-2.5">
        <ThemeTiles />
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
      <SelectedThemeEditor />
    </div>
  )
}
