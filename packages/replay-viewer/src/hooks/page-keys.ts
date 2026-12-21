import type { KeyboardEvent as ReactKeyboardEvent } from 'react'

// keys the page's own content inside the frame handled itself. a key already blocked before it reached the content,
// such as by a page that stops the arrows from scrolling the document, doesn't count
const blockedOnArrival = new WeakSet<Event>()
const handledInside = new WeakSet<Event>()

export const pageKeyHandlers = {
  onKeyDownCapture: (event: ReactKeyboardEvent) => {
    if (event.defaultPrevented) {
      blockedOnArrival.add(event.nativeEvent)
    }
  },
  onKeyDown: (event: ReactKeyboardEvent) => {
    if (event.defaultPrevented && !blockedOnArrival.has(event.nativeEvent)) {
      handledInside.add(event.nativeEvent)
    }
  },
}

export function isHandledByPage(event: Event): boolean {
  return handledInside.has(event)
}
