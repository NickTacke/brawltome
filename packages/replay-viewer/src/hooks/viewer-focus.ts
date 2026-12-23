// in this viewer itself, not in one that sits inside its children
export function isInViewer(root: HTMLElement | null, target: EventTarget | null): boolean {
  // a viewer that failed has no root, which must not match a click outside every viewer
  return root !== null && target instanceof Element && target.closest('.btv') === root
}

// the keys belong to the viewer while focus is inside it, or while nothing has focus and the viewer was the last thing
// clicked, so two viewers on a page never both take a key
export function hasKeys(root: HTMLElement | null, wasClickedLast: boolean): boolean {
  const focused = document.activeElement
  const isIdle = focused === null || focused === document.body

  return isIdle ? wasClickedLast : isInViewer(root, focused)
}
