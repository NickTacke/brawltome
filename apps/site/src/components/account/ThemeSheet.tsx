import { Plus } from 'lucide-react'
import { SelectedThemeEditor } from '../theme/ThemeEditor'
import { ThemeTiles } from '../theme/ThemeTiles'
import { maximumSavedThemes } from '../theme/theme-storage'
import { useThemes } from '../theme/use-themes'
import { buttonStyle, sectionTitleStyle } from './account-styles'

// each tile is a piece of the page in that theme, and hovering one recolours the whole page
export function ThemeSheet() {
  const { savedThemes, createTheme } = useThemes()

  return (
    <section className="xl:mx-12">
      <div className="flex h-11 items-center gap-2">
        <h2 className={`flex-1 ${sectionTitleStyle}`}>Theme</h2>
        {savedThemes.length < maximumSavedThemes && (
          <button type="button" onClick={createTheme} className={buttonStyle}>
            <Plus className="-ml-0.5 size-4" aria-hidden="true" />
            New theme
          </button>
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <ThemeTiles />
      </div>
      <div className="max-w-md">
        <SelectedThemeEditor />
      </div>
    </section>
  )
}
