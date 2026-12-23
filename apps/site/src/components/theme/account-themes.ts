import { writeAccountTheme } from '../../server/account'
import { createThemeAccount } from './theme-account'
import { readAgreed, readBrowserThemes, storeAgreed, storeMerged } from './theme-store'
import type { ThemeWrite } from './theme-sync'

function send(write: ThemeWrite) {
  if (write.kind !== 'save') {
    return writeAccountTheme({ data: write })
  }

  const { id, name, colours } = write.theme

  return writeAccountTheme({ data: { kind: 'save', theme: { id, name, ...colours } } })
}

// one for the whole page: the rail's read of the account brings its themes, every picker sends its changes
export const themeAccount = createThemeAccount({
  readBrowser: readBrowserThemes,
  readAgreed,
  storeMerged,
  storeAgreed,
  send,
})
