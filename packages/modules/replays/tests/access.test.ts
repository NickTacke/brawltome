import { expect, test } from 'bun:test'
import { canUseReplays } from '../domain/access'

test('everyone may use replays once they are open, and only operators before that', () => {
  expect(canUseReplays({ isOpen: true, operatorAccountIds: [] }, 'visitor')).toBe(true)
  expect(canUseReplays({ isOpen: false, operatorAccountIds: ['operator'] }, 'operator')).toBe(true)
  expect(canUseReplays({ isOpen: false, operatorAccountIds: ['operator'] }, 'visitor')).toBe(false)
})
