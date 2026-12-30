import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import type { ReactNode } from 'react'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { PcSignOutAnswer } from '../src/components/account/account-model'
import { PcList } from '../src/components/account/PcList'
import { AnswerLink } from '../src/components/desktop-link/AnswerLink'
import type { LinkAnswer } from '../src/components/desktop-link/desktop-link-model'
import { installDom } from './dom'

let root: Root
let host: HTMLElement
let sent: string[]
let hasLeft: boolean
let answer: (answer: never) => void

function waitForAnswer<Answer>(call: string): Promise<Answer> {
  sent.push(call)

  return new Promise((resolve) => {
    answer = resolve
  })
}

const leave = async () => {
  hasLeft = true
}

function show(element: ReactNode): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root.render(element))
}

function buttonFor(label: string): HTMLButtonElement | undefined {
  return [...host.querySelectorAll('button')].find(
    (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent?.trim()) === label,
  )
}

function press(label: string): void {
  act(() => buttonFor(label)?.click())
}

async function answerWith(next: LinkAnswer | PcSignOutAnswer): Promise<void> {
  await act(async () => answer(next as never))
}

installDom()

beforeEach(() => {
  sent = []
  hasLeft = false
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('approving the app', () => {
  const question = {
    code: 'ABCD-2345',
    deviceName: 'DESKTOP-7QK2',
    account: { id: 'ada', displayName: 'Ada', avatarUrl: null },
  }

  const ports = {
    approve: () => waitForAnswer<LinkAnswer>('approve'),
    deny: () => waitForAnswer<LinkAnswer>('deny'),
    leave,
  }

  beforeEach(() => show(<AnswerLink question={question} ports={ports} />))

  test('shows who, which pc and the code, and sends nothing by itself', () => {
    expect(host.textContent).toContain('Ada')
    expect(host.textContent).toContain('DESKTOP-7QK2')
    expect(host.textContent).toContain('ABCD-2345')
    expect(sent).toEqual([])
  })

  test('sends one answer, however often it is pressed', async () => {
    const approve = buttonFor('Approve')

    act(() => {
      approve?.click()
      approve?.click()
    })

    press('Cancel')
    await answerWith({ kind: 'approved' })

    expect(sent).toEqual(['approve'])
    expect(host.textContent).toContain("You're signed in")
    expect(buttonFor('Approve')).toBeUndefined()
  })

  test('says when it was cancelled', async () => {
    press('Cancel')
    await answerWith({ kind: 'denied' })

    expect(sent).toEqual(['deny'])
    expect(host.textContent).toContain('Sign-in cancelled')
  })

  test('says when another account was faster', async () => {
    press('Approve')
    await answerWith({ kind: 'takenByAnother' })

    expect(host.textContent).toContain('Another account approved this')
    expect(host.textContent).not.toContain("You're signed in")
  })

  test('can be tried again after a failure', async () => {
    press('Approve')
    await answerWith({ kind: 'failed' })

    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Try again')

    press('Approve')

    expect(sent).toEqual(['approve', 'approve'])
    expect(host.querySelector('[role="alert"]')).toBeNull()
  })

  test('goes back to signing in when the session is over', async () => {
    press('Approve')
    await answerWith({ kind: 'signedOut' })

    expect(hasLeft).toBe(true)
  })
})

describe('the list of signed-in pcs', () => {
  const usedAt = '2026-12-02T10:00:00.000Z'
  const pc = (deviceName: string) => ({ tokenId: deviceName, deviceName, createdAt: usedAt, lastUsedAt: usedAt })
  const ports = { signOut: (tokenId: string) => waitForAnswer<PcSignOutAnswer>(`sign out ${tokenId}`), leave }

  beforeEach(() => show(<PcList loadedPcs={[pc('Laptop'), pc('Desktop')]} ports={ports} />))

  test('drops a pc once it is signed out', async () => {
    press('Sign out Laptop')

    expect(host.textContent).toContain('Laptop')

    await answerWith({ kind: 'removed' })

    expect(sent).toEqual(['sign out Laptop'])
    expect(host.textContent).not.toContain('Laptop')
    expect(host.textContent).toContain('Desktop')
  })

  test('keeps a pc that could not be signed out, and says so on its button', async () => {
    press('Sign out Laptop')
    await answerWith({ kind: 'failed' })

    expect(buttonFor('Try again to sign out Laptop')?.textContent).toBe('Try again')
    expect(buttonFor('Sign out Desktop')?.textContent).toBe('Sign out')
  })
})
