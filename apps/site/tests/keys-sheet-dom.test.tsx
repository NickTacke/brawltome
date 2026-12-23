import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { AccountApiContract } from '@brawltome/contracts'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, useState } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { ApiKeyWriteAnswer } from '../src/components/account/account-model'
import { KeysSheet } from '../src/components/account/KeysSheet'

const secret = 'bt_k9Wd4Zr81LmQeXv7TbNc02HsYpGu5AjF'

function apiWith(names: string[]): AccountApiContract {
  const keys = names.map((name, index) => ({
    id: `3b1f0c52-6d0e-4c1b-9a53-00000000000${index}`,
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
// what the page reads the next time it loads
let stored: AccountApiContract
let answer: (answer: ApiKeyWriteAnswer) => void

function waitForAnswer(call: string): Promise<ApiKeyWriteAnswer> {
  sent.push(call)

  return new Promise((resolve) => {
    answer = resolve
  })
}

function Page() {
  const [api, setApi] = useState(stored)

  const ports = {
    create: (name: string) => waitForAnswer(`create ${name}`),
    remove: (id: string) => waitForAnswer(`remove ${id.at(-1)}`),
    reload: async () => setApi(stored),
  }

  return <KeysSheet loadedApi={api} ports={ports} />
}

function show(names: string[]): void {
  stored = apiWith(names)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root.render(<Page />))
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
