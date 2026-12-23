import type { AccountThemesContract } from '@brawltome/contracts'
import type { ThemeChoice } from './theme-storage'
import type { MergedThemes, ThemeWrite } from './theme-sync'
import { afterWrite, mergeAccountThemes, writesToAccount } from './theme-sync'

export type ThemeWriteAnswer = { kind: 'saved' } | { kind: 'signedOut' } | { kind: 'failed' }

type ThemeAccountPorts = {
  readBrowser: () => ThemeChoice
  readAgreed: () => ThemeChoice | null
  storeMerged: (merged: MergedThemes) => void
  storeAgreed: (agreed: ThemeChoice) => void
  send: (write: ThemeWrite) => Promise<ThemeWriteAnswer>
}

// keeps this browser's themes and the account's the same. a write that fails stays a difference between the two, so it
// is sent again with the next change or the next page load
export function createThemeAccount(ports: ThemeAccountPorts) {
  let isSignedIn = false
  let sentWrites = 0
  let sending: Promise<void> | null = null
  let hasNewChanges = false

  async function sendOnce(): Promise<void> {
    const agreed = ports.readAgreed()

    if (!agreed) {
      return
    }

    for (const write of writesToAccount(ports.readBrowser(), agreed)) {
      sentWrites += 1

      const answer = await ports.send(write).catch((): ThemeWriteAnswer => ({ kind: 'failed' }))

      if (answer.kind === 'signedOut') {
        isSignedIn = false

        return
      }

      if (answer.kind === 'saved') {
        ports.storeAgreed(afterWrite(ports.readAgreed() ?? agreed, write))
      }
    }
  }

  // one pass at a time, so two quick changes to a theme can't reach the account in the wrong order
  async function sendAll(): Promise<void> {
    try {
      do {
        hasNewChanges = false
        await sendOnce()
      } while (hasNewChanges && isSignedIn)
    } finally {
      // in the same step as the last look at hasNewChanges, or a change made in between would wait for nobody
      sending = null
    }
  }

  function followBrowser(): Promise<void> {
    if (!isSignedIn) {
      return Promise.resolve()
    }

    hasNewChanges = true

    sending ??= sendAll()

    return sending
  }

  // a browser that can't store them, as with a full storage, still gets the rest of the answer
  function keepMerged(themes: AccountThemesContract) {
    try {
      ports.storeMerged(mergeAccountThemes(ports.readBrowser(), ports.readAgreed(), themes))
    } catch (error) {
      reportError(error)
    }
  }

  // reads the account through this, so an answer from before one of our own writes can't undo that write
  async function followRead<Answer extends { themes: AccountThemesContract | null }>(
    read: () => Promise<Answer>,
  ): Promise<Answer> {
    const isFreeOfWrites = sending === null
    const writesBefore = sentWrites
    const answer = await read()

    if (answer.themes) {
      isSignedIn = true

      if (isFreeOfWrites && writesBefore === sentWrites) {
        keepMerged(answer.themes)
      }

      void followBrowser()
    }

    return answer
  }

  return { followRead, followBrowser }
}
