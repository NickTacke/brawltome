import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { useShowRow } from '../src/components/leaderboard/use-show-row'

let root: Root
let container: HTMLElement
let scrolledTo: string[]

type BoardProps = { rows: number[]; isLoading?: boolean; found?: number }

const pickable = [1, 2, 3, 4]

function Board({ rows, isLoading = false, found }: BoardProps) {
  const pickRow = useShowRow({ board: rows, isLoading, found })

  return (
    <>
      {pickable.map((key) => (
        <button key={key} type="button" data-pick={key} onClick={() => pickRow(key)} />
      ))}
      {isLoading ? <p>skeleton</p> : rows.map((key) => <p key={key} id={`row-${key}`} />)}
    </>
  )
}

async function pick(key: number): Promise<void> {
  await act(async () => container.querySelector<HTMLElement>(`[data-pick="${key}"]`)?.click())
}

async function show(props: BoardProps): Promise<void> {
  await act(async () => root.render(<Board {...props} />))
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  scrolledTo = []
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)

  spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function scrollIntoView(this: HTMLElement) {
    scrolledTo.push(this.id)
  })
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  mock.restore()
})

const firstPage = [1, 2]
const secondPage = [3, 4]

describe('showing a row that was searched for', () => {
  test('goes to a row on the page at once, each time it is picked', async () => {
    await show({ rows: firstPage })
    await pick(2)
    await show({ rows: firstPage, found: 2 })
    await pick(2)

    expect(scrolledTo).toEqual(['row-2', 'row-2'])
  })

  test('waits for the rows of another page behind a skeleton', async () => {
    await show({ rows: firstPage })
    await pick(4)
    await show({ rows: firstPage, isLoading: true })
    await show({ rows: secondPage, isLoading: true, found: 4 })
    expect(scrolledTo).toEqual([])

    await show({ rows: secondPage, found: 4 })
    expect(scrolledTo).toEqual(['row-4'])
  })

  test('leaves the scroll alone when the address already names a row', async () => {
    await show({ rows: secondPage, found: 4 })

    expect(scrolledTo).toEqual([])
  })

  test('forgets a row once the reader went elsewhere', async () => {
    await show({ rows: firstPage })
    await pick(4)
    await show({ rows: secondPage })

    expect(scrolledTo).toEqual([])
  })
})
