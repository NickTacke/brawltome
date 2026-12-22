import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, useRef } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { FirstPage, LoadPage } from '../src/components/matches/list/match-pages'
import type { MatchPages } from '../src/components/matches/list/use-match-pages'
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
        <li key={match.id} id={match.id} data-match={match.id} />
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

  describe('for a visitor who scrolled down', () => {
    const lineHeight = 64
    let scrolledTo = 0
    let spies: Array<{ mockRestore: () => void }> = []

    // happy-dom has no layout, so a line is as far down as there are lines before it
    const placeOf = (line: Element) => [...(line.parentElement?.children ?? [])].indexOf(line) * lineHeight - scrolledTo
    const placeOfMatch = (id: string) => placeOf(document.querySelector(`#${id}`) ?? document.body)

    beforeEach(() => {
      scrolledTo = 0
      Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scrolledTo })
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 2 * lineHeight })

      spies = [
        spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function measure(this: Element) {
          return new DOMRect(0, placeOf(this), 100, lineHeight)
        }),
        spyOn(window, 'scrollBy').mockImplementation((options) => {
          scrolledTo += typeof options === 'object' ? (options.top ?? 0) : 0
        }),
      ]
    })

    afterEach(() => {
      for (const spy of spies) {
        spy.mockRestore()
      }

      Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
    })

    test('leave the line they look at where it is', async () => {
      await render(pageOf([2, 3], 'old'), async () => pageOf([4, 5, 6], null))
      await act(async () => pages.showMore())
      scrolledTo = 3 * lineHeight
      expect(placeOfMatch('m5')).toBe(0)

      await render(pageOf([1, 2], 'fresh'), async () => pageOf([3, 4, 5, 6], null))
      expect(shownIds()).toBe('m1 m2 m3 m4 m5 m6')
      expect(placeOfMatch('m5')).toBe(0)
    })

    // the list as an api with pages of four would give it, the newest match being the highest number
    const newest = (count: number) => Array.from({ length: 4 }, (_, index) => count - index)
    const first = (count: number) => pageOf(newest(count), `${count - 4}`)
    const loadPage = async (cursor: string) => first(Number(cursor))

    const failToLoad = async () => {
      throw new Error('no answer')
    }

    test('keep the matches on screen, however many come in, and load no more than that takes', async () => {
      await render(first(100), loadPage)
      scrolledTo = 2 * lineHeight
      expect(placeOfMatch('m97')).toBe(lineHeight)

      const lengths: number[] = []

      for (const count of [101, 102, 103, 104, 105, 106]) {
        await render(first(count), loadPage)
        expect(placeOfMatch('m97')).toBe(lineHeight)
        lengths.push(pages.list.matches.length)
      }

      expect(lengths).toEqual([8, 8, 8, 8, 12, 12])

      scrolledTo = 0
      await render(first(107), loadPage)
      expect(pages.list.matches).toHaveLength(4)
    })

    test('show the new first page when what was on screen can’t be read again', async () => {
      await render(first(100), loadPage)
      scrolledTo = 2 * lineHeight

      await render(first(101), failToLoad)
      expect(shownIds()).toBe('m101 m100 m99 m98')
      expect(pages.hasFailed).toBe(false)
    })

    test('keep a longer list when it can’t be read again, and say so until it is right again', async () => {
      await render(first(100), loadPage)
      scrolledTo = 2 * lineHeight
      await render(first(101), loadPage)

      await render(first(102), failToLoad)
      expect(pages.list.matches).toHaveLength(8)
      expect(placeOfMatch('m97')).toBe(lineHeight)
      expect(pages.hasFailed).toBe(true)

      await render(first(101), loadPage)
      expect(pages.hasFailed).toBe(false)
    })

    test('keep the matches on screen when Show more is pressed while they are read again', async () => {
      await render(first(100), loadPage)
      scrolledTo = 2 * lineHeight
      await render(first(112), () => Promise.withResolvers<MatchList>().promise)
      await render(first(112), loadPage)

      await act(async () => pages.showMore())
      expect(placeOfMatch('m97')).toBe(lineHeight)
      expect(pages.showMoreCount).toBe(1)
    })

    test('answer Show more also when the first page changes meanwhile', async () => {
      await render(first(100), () => Promise.withResolvers<MatchList>().promise)
      await act(async () => pages.showMore())
      expect(pages.isLoading).toBe(true)

      await render(first(101), loadPage)
      expect(pages.list.matches).toHaveLength(8)
      expect(pages.isLoading).toBe(false)
      expect(pages.showMoreCount).toBe(1)
    })

    test('answer Show more also when the first page changes and changes back meanwhile', async () => {
      const waitForever = () => Promise.withResolvers<MatchList>().promise

      await render(first(100), waitForever)
      await act(async () => pages.showMore())
      await render(first(101), waitForever)

      await render(first(100), loadPage)
      expect(pages.list.matches).toHaveLength(8)
      expect(pages.isLoading).toBe(false)
    })

    test('forget a press of Show more that failed', async () => {
      await render(first(100), failToLoad)
      await act(async () => pages.showMore())
      expect(pages.hasFailed).toBe(true)

      await render(first(101), loadPage)
      expect(pages.list.matches).toHaveLength(4)
      expect(pages.hasFailed).toBe(false)
      expect(pages.showMoreCount).toBe(0)
    })

    test('stay as they are when the first page goes back to them before the others are read', async () => {
      const late = Promise.withResolvers<MatchList>()

      await render(first(100), loadPage)
      scrolledTo = 2 * lineHeight
      await render(first(101), () => late.promise)
      await render(first(100), loadPage)

      await act(async () => late.resolve(first(97)))
      expect(shownIds()).toBe('m100 m99 m98 m97')
    })

    test('never go back to an older list when its pages come in late', async () => {
      const late = Promise.withResolvers<MatchList>()

      await render(first(100), loadPage)
      scrolledTo = 2 * lineHeight
      await render(first(101), () => late.promise)

      scrolledTo = 0
      await render(first(102), loadPage)
      await act(async () => late.resolve(first(97)))
      expect(shownIds()).toBe('m102 m101 m100 m99')
    })
  })
})
