import { Plus } from 'lucide-react'
import { DeletedTheme } from '../theme/DeletedTheme'
import { ThemeEditor } from '../theme/ThemeEditor'
import { ThemeTiles } from '../theme/ThemeTiles'
import { maximumSavedThemes } from '../theme/theme-storage'
import { useThemeDraft } from '../theme/use-theme-draft'
import { useThemes } from '../theme/use-themes'
import { useFocusOnReturn } from '../use-focus-on-return'
import { buttonStyle, sectionTitleStyle } from './account-styles'

// each tile is a piece of the page in that theme, and hovering one recolours the whole page. a theme is made and
// changed right here, in place of the tiles
export function ThemeSheet() {
  const { savedThemes } = useThemes()
  const drafting = useThemeDraft()
  const newThemeButton = useFocusOnReturn<HTMLButtonElement>(drafting.draft !== null)
  const canAdd = savedThemes.length < maximumSavedThemes && !drafting.draft

  return (
    <section className="xl:mx-12">
      <div className="flex h-11 items-center gap-2">
        <h2 className={`flex-1 ${sectionTitleStyle}`}>Theme</h2>
        {canAdd && (
          <button type="button" ref={newThemeButton} onClick={drafting.startNew} className={buttonStyle}>
            <Plus className="-ml-0.5 size-4" aria-hidden="true" />
            New theme
          </button>
        )}
      </div>
      <div className="mt-3">
        {drafting.draft ? (
          <ThemeEditor drafting={drafting} />
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <ThemeTiles onEdit={drafting.startEdit} />
          </div>
        )}
        <DeletedTheme drafting={drafting} />
      </div>
    </section>
  )
}
