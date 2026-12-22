import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, useRef } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { FirstPage } from '../src/components/matches/list/match-pages'
import type { LoadPage, MatchPages } from '../src/components/matches/list/use-match-pages'
import { useMatchPages } from '../src/components/matches/list/use-match-pages'
import type { ListMatch, MatchList } from '../src/components/matches/matches-model'

let root: Root
let container: HTMLElement

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

let pages: MatchPages

function Pages({ first, loadPage, onRender }: { first: FirstPage; loadPage: LoadPage; onRender: typeof keep }) {
  const list = useRef<HTMLUListElement>(null)
  const latest = useMatchPages(first, loadPage, list)

  onRender(latest)

  return (
    <ul ref={list}>
      {latest.list.matches.map((match) => (
        <li key={match.id} id={match.id} />
      ))}
    </ul>
  )
}

function keep(latest: MatchPages): void {
  pages = latest
}

// only the id matters to how pages join
const shownIds = () => pages.list.matches.map((match) => match.id).join(' ')

const pageOf = (places: number[], nextCursor: string | null): MatchList => ({
  matches: places.map((place) => ({ id: `m${place}` }) as ListMatch),
  nextCursor,
})

describe('the pages of a list', () => {
  async function render(first: FirstPage, loadPage: LoadPage): Promise<void> {
    await act(async () => root.render(<Pages first={first} loadPage={loadPage} onRender={keep} />))
  }

  test('are read again when a new match came in, and shown at once', async () => {
    const answers: Record<string, MatchList> = { old: pageOf([4, 5], 'end'), fresh: pageOf([3, 4, 5], 'end') }
    const waiting = Promise.withResolvers<undefined>()

    await render(pageOf([2, 3], 'old'), async (cursor) => answers[cursor] ?? pageOf([], null))
    await act(async () => pages.showMore())
    expect(shownIds()).toBe('m2 m3 m4 m5')

    const readSlowly = async (cursor: string) => {
      await waiting.promise

      return answers[cursor] ?? pageOf([], null)
    }

    await render(pageOf([1, 2], 'fresh'), readSlowly)
    // a list that went back to its first page would take the page from under the visitor
    expect(shownIds()).toBe('m2 m3 m4 m5')
    expect(pages.isLoading).toBe(false)

    await act(async () => waiting.resolve(undefined))
    expect(shownIds()).toBe('m1 m2 m3 m4 m5')
  })

  test('that couldn’t be read again stay, and can be asked for once more', async () => {
    const first = pageOf([2, 3], 'old')

    await render(first, async () => pageOf([4, 5], null))
    await act(async () => pages.showMore())

    await render(pageOf([1, 2], 'fresh'), async () => {
      throw new Error('no answer')
    })

    expect(shownIds()).toBe('m2 m3 m4 m5')
    expect(pages.hasFailed).toBe(true)

    await render(pageOf([1, 2], 'fresh'), async () => pageOf([3, 4, 5], null))
    await act(async () => pages.showMore())
    expect(shownIds()).toBe('m1 m2 m3 m4 m5')
    expect(pages.hasFailed).toBe(false)
  })

  test('without Show more follow the first page alone', async () => {
    const asked: string[] = []

    const loadPage = async (cursor: string) => {
      asked.push(cursor)

      return pageOf([], null)
    }

    await render(pageOf([2, 3], 'old'), loadPage)
    await render(pageOf([1, 2], 'fresh'), loadPage)

    expect(shownIds()).toBe('m1 m2')
    expect(asked).toEqual([])
  })

  test('keep the first page’s last match for a visitor who scrolled down to it', async () => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 640 })

    await render(pageOf([3, 4], 'old'), async () => pageOf([], null))
    await render(pageOf([1, 2], 'fresh'), async () => pageOf([3, 4], 'end'))

    expect(shownIds()).toBe('m1 m2 m3 m4')

    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
  })

  // happy-dom has no layout, so a line is as far down as there are lines before it
  test('read again leave the line the visitor looks at where it is', async () => {
    const lineHeight = 64
    let scrolledTo = 3 * lineHeight

    const placeOf = (line: Element) => [...(line.parentElement?.children ?? [])].indexOf(line) * lineHeight - scrolledTo

    const rects = spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function measure(this: Element) {
      return new DOMRect(0, placeOf(this), 100, lineHeight)
    })

    const scrolls = spyOn(window, 'scrollBy').mockImplementation((options) => {
      scrolledTo += typeof options === 'object' ? (options.top ?? 0) : 0
    })

    await render(pageOf([2, 3], 'old'), async () => pageOf([4, 5, 6], null))
    await act(async () => pages.showMore())
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scrolledTo })

    const looksAt = document.querySelector('#m5')

    expect(looksAt && placeOf(looksAt)).toBe(0)

    await render(pageOf([1, 2], 'fresh'), async () => pageOf([3, 4, 5, 6], null))
    expect(shownIds()).toBe('m1 m2 m3 m4 m5 m6')
    expect(looksAt && placeOf(looksAt)).toBe(0)

    rects.mockRestore()
    scrolls.mockRestore()
  })
})
