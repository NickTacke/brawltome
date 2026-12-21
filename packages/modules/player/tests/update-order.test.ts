import { describe, expect, test } from 'bun:test'
import { isNewerUpdate } from '../domain/update-order'

const earlier = '2026-08-09T22:00:00.000001Z'
const later = '2026-08-09T22:00:00.000002Z'
const lowerId = '00000000-0000-4000-8000-000000000001'
const higherId = '00000000-0000-4000-8000-000000000002'

describe('update order', () => {
  test('goes by creation time before operation id', () => {
    const earlierUpdate = { createdAt: earlier, operationId: higherId }
    const laterUpdate = { createdAt: later, operationId: lowerId }

    expect(isNewerUpdate(laterUpdate, earlierUpdate)).toBe(true)
    expect(isNewerUpdate(earlierUpdate, laterUpdate)).toBe(false)
  })

  test('goes by operation id when both were created at the same time', () => {
    const lowerUpdate = { createdAt: earlier, operationId: lowerId }
    const higherUpdate = { createdAt: earlier, operationId: higherId }

    expect(isNewerUpdate(higherUpdate, lowerUpdate)).toBe(true)
    expect(isNewerUpdate(lowerUpdate, higherUpdate)).toBe(false)
  })

  test('does not count an update as newer than itself', () => {
    const update = { createdAt: earlier, operationId: lowerId }

    expect(isNewerUpdate(update, update)).toBe(false)
  })

  test('puts a missing operation id first when both were created at the same time', () => {
    const withoutId = { createdAt: earlier, operationId: null }
    const withId = { createdAt: earlier, operationId: lowerId }

    expect(isNewerUpdate(withId, withoutId)).toBe(true)
    expect(isNewerUpdate(withoutId, withId)).toBe(false)
    expect(isNewerUpdate(withoutId, withoutId)).toBe(false)
  })

  test('puts an update without a creation time before every other', () => {
    const undated = { createdAt: null, operationId: higherId }
    const dated = { createdAt: earlier, operationId: lowerId }

    expect(isNewerUpdate(dated, undated)).toBe(true)
    expect(isNewerUpdate(undated, dated)).toBe(false)
    expect(isNewerUpdate(undated, undated)).toBe(false)
  })
})
