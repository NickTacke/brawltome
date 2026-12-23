import { Plus } from 'lucide-react'
import { useFocusOnReturn } from '../use-focus-on-return'
import { DeletedTheme } from './DeletedTheme'
import { ThemeEditor } from './ThemeEditor'
import { themeTileStyle } from './ThemeTile'
import { ThemeTiles } from './ThemeTiles'
import { maximumSavedThemes } from './theme-storage'
import { useThemeDraft } from './use-theme-draft'
import { useThemes } from './use-themes'

// the whole of choosing a theme in one small box, for the footer's menu. while a theme is made or changed its
// editor stands in place of the tiles, there is no room for both
export function ThemePicker() {
  const { savedThemes } = useThemes()
  const drafting = useThemeDraft()
  const newThemeTile = useFocusOnReturn<HTMLButtonElement>(drafting.draft !== null)

  if (drafting.draft) {
    return <ThemeEditor drafting={drafting} />
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-2.5">
        <ThemeTiles onEdit={drafting.startEdit} />
        {savedThemes.length < maximumSavedThemes && (
          <button
            type="button"
            ref={newThemeTile}
            onClick={drafting.startNew}
            className={`${themeTileStyle} items-center justify-center gap-2 text-soft ring-1 ring-line transition-colors ring-inset hover:text-strong hover:ring-soft/60`}
          >
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            New theme
          </button>
        )}
      </div>
      <DeletedTheme drafting={drafting} />
    </div>
  )
}
