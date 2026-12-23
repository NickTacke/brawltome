import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { AccountApiContract } from '@brawltome/contracts'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { ApiKeyWriteAnswer } from '../src/components/account/account-model'
import { KeysSheet } from '../src/components/account/KeysSheet'
import type { KeyWritePorts } from '../src/components/account/use-key-writes'

const secret = 'bt_k9Wd4Zr81LmQeXv7TbNc02HsYpGu5AjF'

function apiWith(names: string[]): AccountApiContract {
  const keys = names.map((name) => ({
    id: name,
    name,
    prefix: 'bt_7Qm2x',
    createdAt: '2026-12-02T10:00:00.000Z',
    lastUsedAt: null,
  }))

  return { keys, usage: [] }
}

let root: Root
let host: HTMLElement
let sent: string[]
// what the page gets when it reads the keys again, null when it can't
let stored: AccountApiContract | null
let hasLeft: boolean
let answer: (answer: ApiKeyWriteAnswer) => void

function waitForAnswer(call: string): Promise<ApiKeyWriteAnswer> {
  sent.push(call)

  return new Promise((resolve) => {
    answer = resolve
  })
}

const ports: KeyWritePorts = {
  create: (name) => waitForAnswer(`create ${name}`),
  remove: (id) => waitForAnswer(`remove ${id}`),
  read: async () => (stored ? { status: 'loaded', api: stored } : { status: 'failed' }),
  leave: async () => {
    hasLeft = true
  },
}

function show(names: string[]): void {
  stored = null
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root.render(<KeysSheet loadedApi={apiWith(names)} ports={ports} />))
}

function press(label: string): void {
  const found = [...host.querySelectorAll('button')].find(
    (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent?.trim()) === label,
  )

  if (!found) {
    throw new Error(`no button "${label}" in: ${host.textContent}`)
  }

  act(() => found.click())
}

type InputProps = { onChange: (event: { target: { value: string } }) => void }

// react looked for a page when it was loaded, before there was one, and hears no input events since. so this calls what
// typing would
function nameKey(name: string): void {
  press('New key')

  const input = host.querySelector('input')
  const props = Object.entries(input ?? {}).find(([key]) => key.startsWith('__reactProps$'))?.[1] as InputProps

  act(() => props.onChange({ target: { value: name } }))
}

async function answerWith(next: ApiKeyWriteAnswer): Promise<void> {
  await act(async () => answer(next))
}

function alertText(): string | undefined {
  return host.querySelector('[role="alert"]')?.textContent
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

beforeEach(() => {
  sent = []
  hasLeft = false
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('making a key', () => {
  test('sends it once and shows it until it is closed', async () => {
    show([])
    nameKey('Discord bot')
    press('Create')
    press('Create')
    await answerWith({ kind: 'created', secret, api: apiWith(['Discord bot']) })

    expect(sent).toEqual(['create Discord bot'])
    expect(host.textContent).toContain(secret)

    press('Done')
    press('Close without copying')

    expect(host.textContent).not.toContain(secret)
  })

  test('shows a key whose answer got lost, so a retry is no surprise', async () => {
    show([])
    nameKey('Discord bot')
    press('Create')
    stored = apiWith(['Discord bot'])
    await answerWith({ kind: 'failed' })

    expect(alertText()).toBe('Not saved')
    expect(host.textContent).toContain('Discord bot')
  })

  test('stops where another tab filled the list', async () => {
    show(['1', '2', '3', '4'])
    nameKey('Discord bot')
    press('Create')
    stored = apiWith(['1', '2', '3', '4', '5'])
    await answerWith({ kind: 'failed' })

    expect(host.textContent).toContain('5 of 5')
    expect(host.querySelector('input')).toBeNull()

    press('Delete 5')
    press('Delete key')
    await answerWith({ kind: 'deleted', api: apiWith(['1', '2', '3', '4']) })

    expect(host.querySelector('input')).toBeNull()
  })

  test('keeps the typed name for a retry when nothing can be read', async () => {
    show(['First'])
    nameKey('Discord bot')
    press('Create')
    await answerWith({ kind: 'failed' })
    press('Retry')

    expect(host.textContent).toContain('First')
    expect(sent).toEqual(['create Discord bot', 'create Discord bot'])
  })

  test('starts clean after a create that failed once it was cancelled', async () => {
    show([])
    nameKey('Discord bot')
    press('Create')
    press('Cancel')
    await answerWith({ kind: 'failed' })
    press('New key')

    expect(alertText()).toBeUndefined()
  })

  test('leaves the page when the session is over', async () => {
    show([])
    nameKey('Discord bot')
    press('Create')
    await answerWith({ kind: 'signedOut' })

    expect(hasLeft).toBe(true)
  })
})

describe('deleting a key', () => {
  test('a closed key stays closed when the answer comes after', async () => {
    show(['Old'])
    nameKey('New')
    press('Create')
    await answerWith({ kind: 'created', secret, api: apiWith(['Old', 'New']) })
    press('Delete Old')
    press('Delete key')
    press('Done')
    press('Close without copying')
    await answerWith({ kind: 'deleted', api: apiWith(['New']) })

    expect(host.textContent).not.toContain(secret)
    expect(host.textContent).not.toContain('Old')
  })

  test('a deleted key stays gone when the next delete fails', async () => {
    show(['First', 'Second'])
    press('Delete First')
    press('Delete key')
    await answerWith({ kind: 'deleted', api: apiWith(['Second']) })
    press('Delete Second')
    press('Delete key')
    await answerWith({ kind: 'failed' })

    expect(host.textContent).not.toContain('First')
    expect(alertText()).toBe('Not deleted')
  })

  test('an open key stays open when a delete fails', async () => {
    show(['Old'])
    nameKey('New')
    press('Create')
    await answerWith({ kind: 'created', secret, api: apiWith(['Old', 'New']) })
    press('Delete Old')
    press('Delete key')
    await answerWith({ kind: 'failed' })

    expect(host.textContent).toContain(secret)
    expect(alertText()).toBe('Not deleted')
  })

  test('a failure only shows at the key it happened to', async () => {
    show(['First', 'Second'])
    press('Delete First')
    press('Delete key')
    await answerWith({ kind: 'failed' })

    expect(alertText()).toBe('Not deleted')

    press('Cancel')
    press('Delete Second')

    expect(alertText()).toBeUndefined()
  })
})
