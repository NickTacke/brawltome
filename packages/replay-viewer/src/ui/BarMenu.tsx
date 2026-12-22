import type { ReactNode, RefObject } from 'react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

// closes on a click outside it or on Escape. focus inside the menu goes back to its button, and that Escape is the
// menu's alone, so a dialog the viewer sits in stays open
function useDismiss(isOpen: boolean, menuRef: RefObject<HTMLElement | null>, close: () => void): void {
  useEffect(() => {
    const menu = menuRef.current

    if (!isOpen || !menu) {
      return
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.contains(event.target)) {
        close()
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return
      }

      close()

      if (menu.contains(document.activeElement)) {
        event.stopPropagation()
        menu.querySelector<HTMLButtonElement>('.btv-menu-button')?.focus()
      }
    }

    window.addEventListener('pointerdown', onPointerDown)
    // capture, so it runs before a host dialog's own Escape handler
    window.addEventListener('keydown', onKeyDown, true)

    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [isOpen, menuRef, close])
}

type BarMenuProps = {
  // what the menu is called, for the button's hint and for screen readers
  name: string
  // the value it holds, said after its name where the button shows it
  value?: string
  // what stands on the button
  face: ReactNode
  className?: string
  children: ReactNode
}

// a button in the bar with a panel over it
export function BarMenu({ name, value, face, className = '', children }: BarMenuProps) {
  const [isOpen, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const panelId = useId()

  const close = useCallback(() => setOpen(false), [])

  useDismiss(isOpen, menuRef, close)

  return (
    <div ref={menuRef} className={`btv-menu ${className}`}>
      <button
        type="button"
        className="btv-button btv-menu-button"
        aria-label={value ? `${name}, ${value}` : name}
        title={isOpen ? undefined : name}
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={() => setOpen(!isOpen)}
      >
        {face}
      </button>
      {isOpen ? (
        <div id={panelId} className="btv-menu-panel" role="group" aria-label={name}>
          {children}
        </div>
      ) : null}
    </div>
  )
}
