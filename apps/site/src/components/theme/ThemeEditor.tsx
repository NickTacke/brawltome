import type { KeyboardEvent, SubmitEvent } from 'react'
import { buttonStyle, quietButtonStyle } from '../button-styles'
import { isTouchScreen, useFocusOnShow } from '../use-focus-on-show'
import { useWholeInView } from '../use-whole-in-view'
import { ColourPicker } from './ColourPicker'
import { accentRange, pageRange } from './colour-ranges'
import { maximumNameLength } from './theme-names'
import type { ThemeColours } from './theme-palettes'
import type { ThemeDrafting } from './use-theme-draft'

// makes or changes a theme where the themes are, with the whole site as its preview. nothing is kept until save
export function ThemeEditor({ drafting }: { drafting: ThemeDrafting }) {
  const { draft, change, save, cancel, remove } = drafting
  // a name is the first thing a theme can get, but on a phone its keyboard would cover the colours
  const nameInput = useFocusOnShow<HTMLInputElement>(!isTouchScreen())

  const form = useWholeInView<HTMLFormElement>()

  if (!draft) {
    return null
  }

  const { theme, isNew } = draft

  const changeColour = (key: keyof ThemeColours, hex: string) =>
    change({ ...theme, colours: { ...theme.colours, [key]: hex } })

  // marked as handled, so a menu around the editor stays open and only the draft goes
  function leaveOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault()
      cancel()
    }
  }

  function submit(event: SubmitEvent) {
    event.preventDefault()
    save()
  }

  return (
    <form ref={form} onSubmit={submit} onKeyDown={leaveOnEscape} className="@container scroll-my-4">
      <input
        ref={nameInput}
        value={theme.name}
        maxLength={maximumNameLength}
        aria-label="Theme name"
        placeholder="Theme name"
        autoComplete="off"
        onFocus={(event) => event.target.select()}
        onChange={(event) => change({ ...theme, name: event.target.value })}
        className="h-11 w-full rounded-control border border-line bg-transparent px-3.5 font-semibold text-strong outline-none transition-colors placeholder:font-normal placeholder:text-soft/70 focus:border-soft/60"
      />
      <div className="mt-2 grid gap-x-6 gap-y-3 @lg:grid-cols-2">
        <ColourPicker
          key={`${theme.id}-page`}
          label="Background"
          value={theme.colours.page}
          range={pageRange}
          onChange={(hex) => changeColour('page', hex)}
        />
        <ColourPicker
          key={`${theme.id}-accent`}
          label="Accent"
          value={theme.colours.accent}
          range={accentRange}
          onChange={(hex) => changeColour('accent', hex)}
        />
      </div>
      <div className="mt-4 flex items-center gap-2">
        {!isNew && (
          <button type="button" onClick={remove} className={`-ml-2 hover:text-red-400! ${quietButtonStyle}`}>
            Delete
          </button>
        )}
        <span className="flex-1" />
        <button type="button" onClick={cancel} className={quietButtonStyle}>
          Cancel
        </button>
        <button type="submit" className={buttonStyle}>
          Save
        </button>
      </div>
    </form>
  )
}
