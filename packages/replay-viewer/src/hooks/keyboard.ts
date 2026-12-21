export type KeyAction =
  | { type: 'toggle' }
  | { type: 'step'; steps: number }
  | { type: 'second'; seconds: number }
  | { type: 'start' }
  | { type: 'end' }
  | { type: 'speed'; direction: -1 | 1 }
  | { type: 'camera' }
  | { type: 'fullscreen' }
  | { type: 'knockout'; direction: -1 | 1 }

// the shortcuts, as the README lists them
export function actionOfKey(key: string, isShift: boolean): KeyAction | undefined {
  switch (key) {
    case ' ':
    case 'k':
    case 'K': {
      return { type: 'toggle' }
    }

    case 'ArrowLeft': {
      return isShift ? { type: 'second', seconds: -1 } : { type: 'step', steps: -1 }
    }

    case 'ArrowRight': {
      return isShift ? { type: 'second', seconds: 1 } : { type: 'step', steps: 1 }
    }

    case ',': {
      return { type: 'step', steps: -1 }
    }

    case '.': {
      return { type: 'step', steps: 1 }
    }

    case 'j':
    case 'J': {
      return { type: 'second', seconds: -5 }
    }

    case 'l':
    case 'L': {
      return { type: 'second', seconds: 5 }
    }

    case 'Home': {
      return { type: 'start' }
    }

    case 'End': {
      return { type: 'end' }
    }

    case '[': {
      return { type: 'speed', direction: -1 }
    }

    case ']': {
      return { type: 'speed', direction: 1 }
    }

    case 'c':
    case 'C': {
      return { type: 'camera' }
    }

    case 'f':
    case 'F': {
      return { type: 'fullscreen' }
    }

    case 'n':
    case 'N': {
      return { type: 'knockout', direction: 1 }
    }

    case 'p':
    case 'P': {
      return { type: 'knockout', direction: -1 }
    }

    default: {
      return undefined
    }
  }
}

// keys a focused control handles itself: a button or checkbox takes Space and Enter, a select its arrows
function isOwnKey(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  const isPress = key === ' ' || key === 'Enter'

  if (target instanceof HTMLButtonElement || target instanceof HTMLSelectElement) {
    return isPress || (target instanceof HTMLSelectElement && key.startsWith('Arrow'))
  }

  if (target instanceof HTMLInputElement) {
    return isPress
  }

  return false
}

export function keyActionOf(event: KeyboardEvent): KeyAction | undefined {
  if (event.altKey || event.ctrlKey || event.metaKey || isOwnKey(event.target, event.key)) {
    return undefined
  }

  return actionOfKey(event.key, event.shiftKey)
}
