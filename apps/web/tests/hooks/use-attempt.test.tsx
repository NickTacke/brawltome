import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { useAttempt } from '../../src/hooks/useAttempt'

function Attempt({ requestKey }: { requestKey: string | null }) {
  return <output>{useAttempt(requestKey)}</output>
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('useAttempt', () => {
  test('counts a new attempt for each key change, also back to an earlier key', () => {
    const container = document.createElement('div')
    const root = createRoot(container)

    const attemptFor = (requestKey: string | null) => {
      act(() => root.render(<Attempt requestKey={requestKey} />))

      return container.textContent
    }

    expect(attemptFor('solo:1')).toBe('0')
    expect(attemptFor('solo:1')).toBe('0')
    expect(attemptFor('solo:2')).toBe('1')
    expect(attemptFor('solo:1')).toBe('2')
    expect(attemptFor(null)).toBe('3')

    act(() => root.unmount())
  })
})
