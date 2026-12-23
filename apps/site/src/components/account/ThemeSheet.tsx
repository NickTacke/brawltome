import { Plus } from 'lucide-react'
import { SelectedThemeEditor } from '../theme/ThemeEditor'
import { ThemeTiles } from '../theme/ThemeTiles'
import { maximumSavedThemes } from '../theme/theme-storage'
import { useThemes } from '../theme/use-themes'
import { buttonStyle, sectionTitleStyle, sheetStyle } from './account-styles'

// the palettes are the picture here. hovering one recolours the whole page, so the page is its own preview
export function ThemeSheet() {
  const { savedThemes, createTheme } = useThemes()

  return (
    <section className={sheetStyle}>
      <div>
        <div className="flex h-11 items-center gap-2">
          <h2 className={`flex-1 ${sectionTitleStyle}`}>Theme</h2>
          {savedThemes.length < maximumSavedThemes && (
            <button type="button" onClick={createTheme} className={buttonStyle}>
              <Plus className="-ml-0.5 size-4" aria-hidden="true" />
              New theme
            </button>
          )}
        </div>
        <SelectedThemeEditor />
      </div>
      <div className="grid grid-cols-2 content-start gap-2.5 sm:grid-cols-3 xl:mx-12 2xl:flex 2xl:flex-wrap">
        <ThemeTiles />
      </div>
    </section>
  )
}
