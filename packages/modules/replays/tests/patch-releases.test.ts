import { describe, expect, test } from 'bun:test'
import type { PatchRelease } from '../patch-releases'
import { periodOf } from '../patch-releases'

const day = (date: string) => new Date(`${date}T00:00:00.000Z`)

function release(patch: string, earliest: string | null, latest: string | null): PatchRelease {
  return { patch, earliest: earliest ? day(earliest) : null, latest: latest ? day(latest) : null }
}

const known = [
  release('10.10', '2026-08-19', '2026-08-20'),
  release('8.03', '2023-12-21', '2023-12-22'),
  release('10.09', '2026-07-29', '2026-07-30'),
]

describe('the period of a patch', () => {
  test('runs from its release to the next one, by version and not by text', () => {
    expect(periodOf('10.09', known)).toEqual({ from: day('2026-07-29'), until: day('2026-08-20') })
    expect(periodOf('8.03', known)).toEqual({ from: day('2023-12-21'), until: day('2026-07-30') })
  })

  test('starts with its own release, whatever another one says', () => {
    const stray = release('1.05', '2027-01-04', '2027-01-12')

    expect(periodOf('8.03', [...known, stray])).toEqual(periodOf('8.03', known))
  })

  test('has no end for the newest', () => {
    expect(periodOf('10.10', known)).toEqual({ from: day('2026-08-19'), until: null })
  })

  test('lies between its neighbours when nobody knows its release', () => {
    expect(periodOf('9.05', known)).toEqual({ from: day('2023-12-21'), until: day('2026-07-30') })
    expect(periodOf('7.05', known)).toEqual({ from: null, until: day('2023-12-22') })
    expect(periodOf('11.00', known)).toEqual({ from: day('2026-08-19'), until: null })
  })

  test('ends once the worker runs a newer patch, also when that one’s release was never found', () => {
    const reported = [...known, release('11.00', null, '2026-10-20'), release('11.01', null, '2026-11-25')]

    expect(periodOf('10.10', reported).until).toEqual(day('2026-10-20'))
    expect(periodOf('11.00', reported).until).toEqual(day('2026-11-25'))
  })

  test('is not moved by an old patch the worker only runs now', () => {
    const reported = [...known, release('8.03', null, '2026-12-22'), release('10.09', null, '2026-12-22')]

    expect(periodOf('8.03', reported)).toEqual(periodOf('8.03', known))
    expect(periodOf('10.09', reported)).toEqual(periodOf('10.09', known))
  })
})
