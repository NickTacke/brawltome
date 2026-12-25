import { describe, expect, test } from 'bun:test'
import { forgetSteps, memoryOf, remember } from '../src/components/matches/memory/page-memory'

describe('what a page remembers', () => {
  test('is told apart by step and by part', () => {
    const memory = new Map([['pages', 2]])

    remember('step-1', 'yours', memory)

    expect(memoryOf('step-1', 'yours')).toBe(memory)
    expect(memoryOf('step-1', 'everyone').size).toBe(0)
    expect(memoryOf('step-2', 'yours').size).toBe(0)
    expect(memoryOf(null, 'yours').size).toBe(0)
  })

  test('goes for steps far back, but not for one that is still used', () => {
    const memory = new Map([['pages', 2]])

    remember('used', 'yours', memory)
    remember('old', 'yours', memory)

    for (let step = 0; step < 49; step++) {
      remember(`later-${step}`, 'page', new Map())
      remember(`later-${step}`, 'yours', new Map())
      remember('used', 'yours', memory)
    }

    expect(memoryOf('used', 'yours')).toBe(memory)
    expect(memoryOf('old', 'yours').size).toBe(0)
  })

  test('can be forgotten at once', () => {
    remember('step-1', 'yours', new Map([['pages', 2]]))
    forgetSteps()

    expect(memoryOf('step-1', 'yours').size).toBe(0)
  })
})
