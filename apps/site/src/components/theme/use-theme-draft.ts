import { useEffect, useState } from 'react'
import { copyName, freeName } from './theme-names'
import type { ThemeBase } from './theme-palettes'
import { presetColours, themePresets, tokensFromColours } from './theme-palettes'
import type { SavedTheme } from './theme-storage'
import { previewTheme, restoreActiveTheme } from './theme-store'
import { useThemes } from './use-themes'

// a theme being made or changed. the page shows it, storage doesn't have it yet
export type ThemeDraft = { theme: SavedTheme; isNew: boolean }

type DeletedTheme = { theme: SavedTheme; wasShown: boolean }

export function useThemeDraft() {
  const { activeId, savedThemes, keepTheme, saveTheme, deleteTheme } = useThemes()
  const [draft, setDraft] = useState<ThemeDraft | null>(null)
  const [deleted, setDeleted] = useState<DeletedTheme | null>(null)

  // a picker that closes in the middle of a draft leaves the chosen theme on the page
  useEffect(() => restoreActiveTheme, [])

  // after the tiles are gone, which put the chosen theme back as they leave, and after another tab chose one
  useEffect(() => {
    if (draft) {
      previewTheme(tokensFromColours(draft.theme.colours))
    }
  }, [draft, activeId])

  function activeBase(): ThemeBase {
    const saved = savedThemes.find(({ id }) => id === activeId)
    const preset = themePresets.find(({ id }) => id === activeId) ?? themePresets[0]

    return saved
      ? { label: saved.name, colours: saved.colours }
      : { label: preset.label, colours: presetColours(preset) }
  }

  function namesBeside(id: string): string[] {
    const others = savedThemes.filter((theme) => theme.id !== id)

    return [...themePresets.map((preset) => preset.label), ...others.map(({ name }) => name)]
  }

  // a new theme starts as a copy of the one on the page, so a liked theme only needs its change
  function startNew() {
    const { label, colours } = activeBase()
    const id = crypto.randomUUID()
    const theme = { id, name: copyName(label, namesBeside(id)), colours }

    setDeleted(null)
    setDraft({ theme, isNew: true })
  }

  function startEdit(theme: SavedTheme) {
    setDeleted(null)
    setDraft({ theme, isNew: false })
  }

  function change(theme: SavedTheme) {
    setDraft((current) => current && { ...current, theme })
  }

  function save() {
    if (draft) {
      saveTheme({ ...draft.theme, name: freeName(draft.theme.name, namesBeside(draft.theme.id)) })
      setDraft(null)
    }
  }

  function cancel() {
    setDraft(null)
    restoreActiveTheme()
  }

  // the stored theme goes, as it was before this edit, and stays at hand to be put back
  function remove() {
    const stored = savedThemes.find(({ id }) => id === draft?.theme.id)

    if (stored) {
      deleteTheme(stored.id, themePresets[0].tokens)
      setDeleted({ theme: stored, wasShown: stored.id === activeId })
    }

    cancel()
  }

  function undoDelete() {
    if (!deleted) {
      return
    }

    const putBack = deleted.wasShown ? saveTheme : keepTheme

    putBack(deleted.theme)
    setDeleted(null)
  }

  return { draft, deleted, startNew, startEdit, change, save, cancel, remove, undoDelete }
}

export type ThemeDrafting = ReturnType<typeof useThemeDraft>
