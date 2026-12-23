import { describe, expect, spyOn, test } from 'bun:test'
import type { AccountThemesContract } from '@brawltome/contracts'
import type { ThemeWriteAnswer } from '../src/components/theme/theme-account'
import { createThemeAccount } from '../src/components/theme/theme-account'
import type { ThemeChoice } from '../src/components/theme/theme-storage'
import type { ThemeWrite } from '../src/components/theme/theme-sync'

const night = { id: 'night', name: 'Night', colours: { page: '#101010', accent: '#ffc799' } }
const onAccount: AccountThemesContract = { selectedId: null, saved: [{ id: 'night', name: 'Night', ...night.colours }] }

function setUp(first: ThemeChoice = { saved: [], activeId: 'slate' }) {
  const sent: ThemeWrite[] = []
  const state = { browser: first, agreed: null as ThemeChoice | null }
  let answerWrite: (write: ThemeWrite) => Promise<ThemeWriteAnswer> = async () => ({ kind: 'saved' })

  const themes = createThemeAccount({
    readBrowser: () => state.browser,
    readAgreed: () => state.agreed,
    storeMerged: ({ browser, agreed }) => Object.assign(state, { browser, agreed }),
    storeAgreed: (agreed) => Object.assign(state, { agreed }),
    send: (write) => {
      sent.push(write)

      return answerWrite(write)
    },
  })

  const signIn = (answer: AccountThemesContract | null = { selectedId: null, saved: [] }) =>
    themes.followRead(async () => ({ themes: answer }))

  return {
    themes,
    state,
    sent,
    signIn,
    answerWith: (next: typeof answerWrite) => {
      answerWrite = next
    },
  }
}

describe('themes of a visitor', () => {
  test('are never sent without an account', async () => {
    const { themes, state, sent, signIn } = setUp()

    await signIn(null)
    state.browser = { saved: [night], activeId: 'night' }
    await themes.followBrowser()

    expect(sent).toEqual([])
  })

  test('go to the account once each', async () => {
    const { themes, state, sent, signIn } = setUp()

    await signIn()
    state.browser = { saved: [night], activeId: 'night' }
    await Promise.all([themes.followBrowser(), themes.followBrowser()])

    expect(sent).toEqual([
      { kind: 'save', theme: night },
      { kind: 'select', id: 'night' },
    ])
  })

  test('arrive in the order of the changes, also while one is on its way', async () => {
    const { themes, state, sent, signIn, answerWith } = setUp()
    const renamed = { ...night, name: 'Renamed' }
    const answers: Array<() => void> = []

    answerWith(
      () =>
        new Promise((resolve) => {
          answers.push(() => resolve({ kind: 'saved' }))
        }),
    )

    await signIn()
    state.browser = { saved: [night], activeId: 'slate' }

    const sending = themes.followBrowser()

    state.browser = { saved: [renamed], activeId: 'slate' }
    void themes.followBrowser()

    expect(sent).toEqual([{ kind: 'save', theme: night }])

    answers[0]?.()
    await Bun.sleep(0)
    answers[1]?.()
    await sending

    expect(sent[1]).toEqual({ kind: 'save', theme: renamed })
    expect(state.agreed?.saved).toEqual([renamed])
  })

  test('are sent again after a failure', async () => {
    const { themes, state, sent, signIn, answerWith } = setUp()

    await signIn()
    answerWith(async () => ({ kind: 'failed' }))
    state.browser = { saved: [night], activeId: 'slate' }
    await themes.followBrowser()

    answerWith(async () => ({ kind: 'saved' }))
    await themes.followBrowser()

    expect(sent).toHaveLength(2)
    expect(state.agreed?.saved).toEqual([night])
  })

  test('stay in the browser once the session is over', async () => {
    const { themes, state, sent, signIn, answerWith } = setUp()

    await signIn()
    answerWith(async () => ({ kind: 'signedOut' }))
    state.browser = { saved: [night], activeId: 'night' }
    await themes.followBrowser()
    await themes.followBrowser()

    expect(sent).toHaveLength(1)
    expect(state.browser.saved).toEqual([night])
  })

  test('are not undone by an answer from before they were deleted', async () => {
    const { themes, state, signIn } = setUp()

    await signIn(onAccount)

    let answerRead: (answer: { themes: AccountThemesContract }) => void = () => undefined

    const slowRead = themes.followRead(
      () =>
        new Promise<{ themes: AccountThemesContract }>((resolve) => {
          answerRead = resolve
        }),
    )

    state.browser = { saved: [], activeId: 'slate' }
    await themes.followBrowser()
    answerRead({ themes: onAccount })
    await slowRead

    expect(state.browser.saved).toEqual([])
    expect(state.agreed?.saved).toEqual([])
  })

  test('are not undone by an answer from before a write that was already on its way', async () => {
    const { themes, state, signIn, answerWith } = setUp()

    await signIn()

    let answerWrite: (answer: ThemeWriteAnswer) => void = () => undefined

    answerWith(
      () =>
        new Promise((resolve) => {
          answerWrite = resolve
        }),
    )

    state.browser = { saved: [night], activeId: 'slate' }

    const sending = themes.followBrowser()

    const read = themes.followRead(async () => {
      answerWrite({ kind: 'saved' })
      await sending

      return { themes: { selectedId: null, saved: [] } }
    })

    await read

    expect(state.browser.saved).toEqual([night])
    expect(state.agreed?.saved).toEqual([night])
  })

  test('that a browser cannot store still leave the rest of the answer', async () => {
    const report = spyOn(globalThis, 'reportError').mockImplementation(() => {})
    const fullStorage = new Error('the quota has been exceeded')

    const themes = createThemeAccount({
      readBrowser: () => ({ saved: [], activeId: 'slate' }),
      readAgreed: () => null,
      storeMerged: () => {
        throw fullStorage
      },
      storeAgreed: () => undefined,
      send: async () => ({ kind: 'saved' }),
    })

    const answer = await themes.followRead(async () => ({ kind: 'signedIn', themes: onAccount }))

    expect(answer.kind).toBe('signedIn')
    expect(report).toHaveBeenCalledWith(fullStorage)

    report.mockRestore()
  })
})
