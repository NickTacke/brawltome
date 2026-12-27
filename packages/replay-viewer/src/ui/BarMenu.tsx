import type { MouseEvent, PointerEvent, ReactNode, RefObject } from 'react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

// closes when a press or the focus lands outside it, on Escape, and when a turned phone hides its button. focus inside
// the menu goes back to its button, and that Escape is the menu's alone, so a dialog the viewer sits in stays open
function useDismiss(isOpen: boolean, menuRef: RefObject<HTMLElement | null>, close: () => void): void {
  useEffect(() => {
    const menu = menuRef.current

    if (!isOpen || !menu) {
      return
    }

    const onOutside = (event: Event) => {
      if (event.target instanceof Node && !menu.contains(event.target)) {
        close()
      }
    }

    const onResize = () => {
      if (getComputedStyle(menu).display === 'none') {
        close()
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return
      }

      close()
      // a clip that is picked is let go of by the next one
      event.preventDefault()

      if (menu.contains(document.activeElement)) {
        event.stopPropagation()
        menu.querySelector<HTMLButtonElement>('.btv-menu-button')?.focus()
      }
    }

    window.addEventListener('pointerdown', onOutside)
    window.addEventListener('focusin', onOutside)
    window.addEventListener('resize', onResize)
    // capture, so it runs before a host dialog's own Escape handler
    window.addEventListener('keydown', onKeyDown, true)

    return () => {
      window.removeEventListener('pointerdown', onOutside)
      window.removeEventListener('focusin', onOutside)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [isOpen, menuRef, close])
}

// a mouse on its way from the button to the panel, or a little off it, keeps it open
const LEAVE_MS = 250

function isAnotherOpen(menu: HTMLElement | null): boolean {
  const open = menu?.closest('.btv-controls')?.querySelector('.btv-menu-button[aria-expanded="true"]')

  return open ? !menu?.contains(open) : false
}

// opens a menu while a mouse is on it, and never closes it in the middle of a drag
function useHover(menuRef: RefObject<HTMLElement | null>, setOpen: (isOpen: boolean) => void) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const onPointerEnter = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') {
      return
    }

    clearTimeout(timerRef.current)

    // passing the button must not lay it under a menu somebody opened
    if (!isAnotherOpen(menuRef.current)) {
      setOpen(true)
    }
  }

  const onPointerLeave = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      timerRef.current = setTimeout(() => {
        // whoever uses it by keyboard keeps it, wherever the mouse goes
        if (!menuRef.current?.querySelector('.btv-menu-panel :focus-visible')) {
          setOpen(false)
        }
      }, LEAVE_MS)
    }
  }

  return { onPointerEnter, onPointerLeave }
}

type BarMenuProps = {
  // what the menu is called, for the button's hint and for screen readers
  name: string
  // the value it holds, said after its name where the button shows it
  value?: string
  // what stands on the button
  face: ReactNode
  className?: string
  // what a click of a mouse on the button does, in a menu that then opens under the mouse alone
  onMousePress?: () => void
  // done closes the menu, for one with a single choice to make
  children: ReactNode | ((done: () => void) => ReactNode)
}

// a button in the bar with a panel over it
export function BarMenu({ name, value, face, className = '', onMousePress, children }: BarMenuProps) {
  const [isOpen, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const buttonId = useId()
  const panelId = useId()

  const close = useCallback(() => setOpen(false), [])

  useDismiss(isOpen, menuRef, close)

  const hover = useHover(menuRef, setOpen)
  // what pressed the button last, as a click doesn't say so in every browser
  const pointerRef = useRef('')

  const press = (event: MouseEvent) => {
    const isMouse = pointerRef.current === 'mouse' && event.detail > 0

    if (onMousePress && isMouse) {
      onMousePress()
      // the press closed the menu that kept this one from opening
      setOpen(true)
    } else {
      setOpen(!isOpen)
    }
  }

  const done = () => {
    close()
    document.getElementById(buttonId)?.focus()
  }

  return (
    <div ref={menuRef} className={`btv-menu ${className}`} {...(onMousePress && hover)}>
      <button
        id={buttonId}
        type="button"
        className="btv-button btv-menu-button"
        aria-label={value ? `${name}, ${value}` : name}
        title={isOpen ? undefined : name}
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onPointerDown={(event) => {
          pointerRef.current = event.pointerType
        }}
        onClick={press}
      >
        {face}
      </button>
      {isOpen ? (
        <div id={panelId} className="btv-menu-panel" role="group" aria-label={name}>
          {typeof children === 'function' ? children(done) : children}
        </div>
      ) : null}
    </div>
  )
}
