function askFirst(event: BeforeUnloadEvent): void {
  event.preventDefault()
}

// has the browser ask before the tab closes. returns what stops that
export function warnBeforeClosing(): () => void {
  window.addEventListener('beforeunload', askFirst)

  return () => window.removeEventListener('beforeunload', askFirst)
}
