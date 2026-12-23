import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import type { ReactNode } from 'react'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { ApiKeyRow } from '../src/components/account/ApiKeyRow'
import { requestText } from '../src/components/account/FirstRequest'
import { MadeKey } from '../src/components/account/MadeKey'
import { NewKeyForm } from '../src/components/account/NewKeyForm'

const secret = 'bt_k9Wd4Zr81LmQeXv7TbNc02HsYpGu5AjF'

const usedKey = {
  id: '3b1f0c52-6d0e-4c1b-9a53-1f2e3d4c5b6a',
  name: 'Tournament bot',
  prefix: 'bt_7Qm2x',
  createdAt: '2026-12-02T10:00:00.000Z',
  lastUsedAt: new Date(Date.now() - 9 * 60_000).toISOString(),
}

let root: Root
let host: HTMLElement
let presses = 0

function countPress(): void {
  presses += 1
}

function show(list: ReactNode): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root.render(<ul>{list}</ul>))
}

function button(label: string): HTMLButtonElement {
  const found = [...host.querySelectorAll('button')].find(
    (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent?.trim()) === label,
  )

  if (!found) {
    throw new Error(`no button "${label}" in: ${host.textContent}`)
  }

  return found
}

function press(label: string): void {
  act(() => button(label).click())
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  presses = 0
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('a made key', () => {
  test('shows the whole key, a request that carries it, and starts on copy', () => {
    show(<MadeKey name="Discord bot" secret={secret} onDone={() => {}} />)

    expect(host.textContent).toContain('Shown once')
    expect(host.textContent).toContain(`Authorization: Bearer ${secret}`)
    expect(requestText(secret)).toContain(`Bearer ${secret}`)
    expect(document.activeElement).toBe(button('Copy key'))
  })

  test('asks once before it closes without a copy', () => {
    show(<MadeKey name="Discord bot" secret={secret} onDone={countPress} />)
    press('Done')

    expect(presses).toBe(0)

    press('Close without copying')

    expect(presses).toBe(1)
  })

  test('closes at once after the key was copied by hand', () => {
    show(<MadeKey name="Discord bot" secret={secret} onDone={countPress} />)

    act(() => {
      host.querySelector('code')?.dispatchEvent(new Event('copy', { bubbles: true }))
    })

    press('Done')

    expect(presses).toBe(1)
  })
})

describe('deleting a key', () => {
  test('keeps the last use in sight while it asks, with the focus on cancel', () => {
    show(<ApiKeyRow apiKey={usedKey} hasFailed={false} onDelete={countPress} onCancel={() => {}} />)
    press('Delete Tournament bot')

    expect(host.textContent).toContain('Used 9 min ago')
    expect(document.activeElement).toBe(button('Cancel'))

    press('Delete key')

    expect(presses).toBe(1)
  })

  test('cancel puts the row back', () => {
    show(<ApiKeyRow apiKey={usedKey} hasFailed={false} onDelete={() => {}} onCancel={countPress} />)
    press('Delete Tournament bot')
    press('Cancel')

    expect(button('Delete Tournament bot')).toBeDefined()
    expect(presses).toBe(1)
  })

  test('says where it was pressed that the delete failed', () => {
    show(<ApiKeyRow apiKey={usedKey} hasFailed onDelete={() => {}} onCancel={() => {}} />)
    press('Delete Tournament bot')

    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Not deleted')
  })
})

describe('naming a key', () => {
  test('starts in the name field and creates nothing without a name', () => {
    show(<NewKeyForm hasFailed={false} onCreate={() => {}} onClose={() => {}} />)

    expect(document.activeElement).toBe(host.querySelector('input'))
    expect(button('Create').disabled).toBe(true)
  })

  test('offers another try where the create failed', () => {
    show(<NewKeyForm hasFailed onCreate={() => {}} onClose={() => {}} />)

    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Not saved')
    expect(button('Retry')).toBeDefined()
  })
})
