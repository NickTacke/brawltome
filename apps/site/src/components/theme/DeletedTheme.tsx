import { quietButtonStyle } from '../button-styles'
import type { ThemeDrafting } from './use-theme-draft'

// a deleted theme can come back until the next theme is made or changed
export function DeletedTheme({ drafting }: { drafting: ThemeDrafting }) {
  const { deleted, undoDelete } = drafting

  if (!deleted) {
    return null
  }

  return (
    <p role="status" className="mt-2 flex h-8 items-center gap-1 text-sm text-soft">
      <span className="min-w-0 truncate">Deleted {deleted.theme.name || 'Untitled'}</span>
      <button type="button" onClick={undoDelete} className={`text-strong! ${quietButtonStyle}`}>
        Undo
      </button>
    </p>
  )
}
