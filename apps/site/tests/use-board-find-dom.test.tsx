import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { useBoardFind } from '../src/components/leaderboard/find/use-board-find'

type Search = { board: string; text: string; answer: (rows: string[]) => Promise<void>; fail: () => Promise<void> }

// a little over the wait after the last key
const typingPauseMs = 250

let root: Root
let container: HTMLElement
let searches: Search[]

// each search stays open until the test answers it
function findOn(board: string) {
  return (text: string) => {
    const { promise, resolve, reject } = Promise.withResolvers<string[]>()

    searches.push({
      board,
      text,
      answer: (rows) => act(async () => resolve(rows)),
      fail: () => act(async () => reject(new Error('search failed'))),
    })

    return promise
  }
}

const findByWeek = findOn('week')
const findByPoints = findOn('points')

function Answer({ typed, find }: { typed: string; find: (text: string) => Promise<string[]> }) {
  const { status, rows } = useBoardFind(find, typed)

  return `${status}: ${rows.join(', ')}`
}

async function type(typed: string, find = findByWeek) {
  await act(async () => root.render(<Answer typed={typed} find={find} />))
}

async function pause() {
  await act(() => Bun.sleep(typingPauseMs))
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  searches = []
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

describe('useBoardFind', () => {
  test('asks once typing stops, for the text without the spaces around it', async () => {
    await type('ho')
    await type(' horn ')
    await pause()

    expect(searches.map(({ text }) => text)).toEqual(['horn'])
    expect(container.textContent).toBe('searching: ')

    await searches[0]?.answer(['Horns', 'Horn Solo'])
    expect(container.textContent).toBe('done: Horns, Horn Solo')
  })

  test('drops an answer that comes after the text has changed', async () => {
    await type('horn')
    await pause()
    await type('rock')
    await pause()
    await searches[1]?.answer(['Rockwell'])
    await searches[0]?.answer(['Horns'])

    expect(container.textContent).toBe('done: Rockwell')
  })

  test('asks again on another board, and drops the answer of the one before', async () => {
    await type('horn', findByWeek)
    await pause()
    await type('horn', findByPoints)
    await pause()

    expect(searches.map(({ board }) => board)).toEqual(['week', 'points'])

    await searches[1]?.answer(['Horns by points'])
    await searches[0]?.answer(['Horns by week'])

    expect(container.textContent).toBe('done: Horns by points')
  })

  test('keeps the last rows up while the next ones load, and none for an empty field', async () => {
    await type('horn')
    await pause()
    await searches[0]?.answer(['Horns'])
    await type('horns')
    expect(container.textContent).toBe('searching: Horns')

    await type(' ')
    expect(container.textContent).toBe('idle: ')
  })

  test('shows no rows after a failed search', async () => {
    await type('horn')
    await pause()
    await searches[0]?.fail()

    expect(container.textContent).toBe('failed: ')
  })
})
