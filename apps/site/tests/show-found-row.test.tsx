import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { act } from 'react'
import { useShowRow } from '../src/components/leaderboard/use-show-row'
import { installDomRoot } from './dom'

const dom = installDomRoot()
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
  await act(async () => dom.container.querySelector<HTMLElement>(`[data-pick="${key}"]`)?.click())
}

async function show(props: BoardProps): Promise<void> {
  await act(async () => dom.root.render(<Board {...props} />))
}

beforeEach(() => {
  scrolledTo = []

  spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function scrollIntoView(this: HTMLElement) {
    scrolledTo.push(this.id)
  })
})

afterEach(() => {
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
