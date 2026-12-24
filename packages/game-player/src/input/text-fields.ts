const notText = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit'])

// whether an element takes in what is typed, so its keys aren't for the game
export function isTextField(element: EventTarget | null | undefined): boolean {
  if (element instanceof HTMLInputElement) {
    return !notText.has(element.type)
  }

  return element instanceof HTMLTextAreaElement || (element instanceof HTMLElement && element.isContentEditable)
}

// the element a key went to, also inside a component with a shadow root
export const isTyped = (event: KeyboardEvent) => isTextField(event.composedPath()[0])
