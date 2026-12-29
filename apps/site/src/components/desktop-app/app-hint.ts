const seenStorageKey = 'brawltome-windows-app-seen'

// runs in the head before the first paint, so the line about the app never moves a page. the server can't tell who
// is on Windows, and a visitor who has seen the app's page doesn't need the line
export const appHintBootScript = `try{if(navigator.userAgent.includes('Windows NT')&&!localStorage.getItem('${seenStorageKey}'))document.documentElement.dataset.appHint=''}catch(e){}`

export function endAppHint() {
  delete document.documentElement.dataset.appHint

  try {
    localStorage.setItem(seenStorageKey, '1')
  } catch {
    // a browser that keeps nothing shows the line again on the next visit
  }
}
