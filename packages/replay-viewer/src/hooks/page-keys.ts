import type { KeyboardEvent as ReactKeyboardEvent } from 'react'

// keys the page's own content inside the frame handled itself. while a key passes through the content, its
// preventDefault also marks it, so a key the page already blocked on the document still counts when the content
// handles it too
const handledInside = new WeakSet<Event>()

function preventInside(this: Event): void {
  handledInside.add(this)
  Event.prototype.preventDefault.call(this)
}

export const pageKeyHandlers = {
  onKeyDownCapture: (event: ReactKeyboardEvent) => {
    Object.defineProperty(event.nativeEvent, 'preventDefault', { value: preventInside, configurable: true })
  },
  onKeyDown: (event: ReactKeyboardEvent) => {
    Reflect.deleteProperty(event.nativeEvent, 'preventDefault')
  },
}

export function isHandledByPage(event: Event): boolean {
  return handledInside.has(event)
}
