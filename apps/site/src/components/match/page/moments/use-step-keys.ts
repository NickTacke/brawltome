import { useEffect } from 'react'
import { useLatest } from '../use-latest'
import type { MomentDrive } from './use-moment-drive'

type StepDrive = Pick<MomentDrive, 'step' | 'replay' | 'togglePlay'> & {
  search: () => void
  // null while nothing is watched
  leave: (() => void) | null
}

// what is open closes first
function isForPage(event: KeyboardEvent): boolean {
  return event.target === document.body && document.querySelector('[aria-expanded="true"]') === null
}

const typedInto = 'input:not([type="checkbox"]), textarea, select, [contenteditable]'

// steps with N, P and R wherever focus is, searches with /, and while nothing has it plays with Space and leaves what is
// watched with Escape, as long as the replay can be seen. it listens before the viewer, which has KOs on the same keys
export function useStepKeys(drive: StepDrive, isSeen: () => boolean): void {
  const driveRef = useLatest(drive)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isTyping = event.target instanceof Element && event.target.matches(typedInto)

      if (isTyping || !isSeen() || event.altKey || event.ctrlKey || event.metaKey) {
        return
      }

      const { step, replay, togglePlay, search, leave } = driveRef.current

      if (event.key === 'Escape') {
        return isForPage(event) ? leave?.() : undefined
      }

      const hasNoFocus = event.target === document.body
      const actions: Record<string, () => unknown> = { n: () => step(1), p: () => step(-1), r: replay, '/': search }
      const action = event.key === ' ' && hasNoFocus && !event.repeat ? togglePlay : actions[event.key.toLowerCase()]

      if (!action) {
        return
      }

      event.preventDefault()
      event.stopImmediatePropagation()
      action()
    }

    window.addEventListener('keydown', onKeyDown, true)

    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [driveRef, isSeen])
}
