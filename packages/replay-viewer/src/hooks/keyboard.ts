export type KeyAction =
  | { type: 'toggle' }
  | { type: 'step'; steps: number }
  | { type: 'second'; seconds: number }
  | { type: 'start' }
  | { type: 'end' }
  | { type: 'speed'; direction: -1 | 1 }
  | { type: 'camera' }
  | { type: 'fullscreen' }
  | { type: 'mute' }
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

    case 'm':
    case 'M': {
      return { type: 'mute' }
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

const sliderKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'])

// inputs that take whatever is typed; a checkbox or a range takes only its own keys
const typedInputs = new Set([
  'text',
  'search',
  'email',
  'url',
  'tel',
  'password',
  'number',
  'date',
  'time',
  'datetime-local',
  'month',
  'week',
])

// a field the visitor types into, such as one the page puts inside the viewer, keeps every key
export function isTypedInto(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) {
    return true
  }

  return target instanceof HTMLInputElement && typedInputs.has(target.type)
}

// keys a focused control handles itself: a field all of them, a button or checkbox Space and Enter, a select its
// arrows, the track or a range its slider keys, a radio its arrows
function isOwnKey(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  if (isTypedInto(target)) {
    return true
  }

  const isRange = target instanceof HTMLInputElement && target.type === 'range'

  if (isRange || target.getAttribute('role') === 'slider') {
    return sliderKeys.has(key)
  }

  const isPress = key === ' ' || key === 'Enter'

  if (target instanceof HTMLSelectElement) {
    return isPress || key.startsWith('Arrow')
  }

  if (target instanceof HTMLButtonElement) {
    return isPress
  }

  if (target instanceof HTMLInputElement) {
    return isPress || (target.type === 'radio' && key.startsWith('Arrow'))
  }

  return false
}

export function keyActionOf(event: KeyboardEvent): KeyAction | undefined {
  if (event.altKey || event.ctrlKey || event.metaKey || isOwnKey(event.target, event.key)) {
    return undefined
  }

  return actionOfHeldKey(event.key, event.shiftKey, event.repeat)
}

function isToggle(action: KeyAction): boolean {
  return action.type === 'toggle' || action.type === 'camera' || action.type === 'fullscreen'
}

// a held key repeats; stepping and seeking may, a toggle flipping back and forth may not
export function actionOfHeldKey(key: string, isShift: boolean, isRepeat: boolean): KeyAction | undefined {
  const action = actionOfKey(key, isShift)

  if (isRepeat && action && isToggle(action)) {
    return undefined
  }

  return action
}
