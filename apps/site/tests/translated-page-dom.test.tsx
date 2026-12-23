import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { surviveTranslatedTexts } from '../src/components/errors/translated-page'
import { FilterSelect } from '../src/components/FilterSelect'
import type { GuildOrder } from '../src/components/guilds/guild-board-search'
import { NumberCells } from '../src/components/guilds/NumberCells'
import { UpdatedTime } from '../src/components/refresh/RefreshStatus'
import { HighlightedText } from '../src/components/search/HighlightedText'
import { routeTree } from '../src/routeTree.gen'
import { guildBoardBody } from './ranking-fixtures'

// what a browser does to the page it translates: an element with new text takes the place of each text
function translate(node: Node): void {
  for (const child of node.childNodes) {
    if (child.nodeType !== Node.TEXT_NODE) {
      translate(child)
      continue
    }

    const translated = document.createElement('font')

    translated.textContent = child.textContent
    child.replaceWith(translated)
  }
}

function textAfterTranslation(before: ReactNode, after: ReactNode): string | null {
  const container = document.createElement('div')
  const root = createRoot(container)

  act(() => root.render(before))
  translate(container)
  act(() => root.render(after))

  const { textContent } = container

  act(() => root.unmount())

  return textContent
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('a page the browser translated', () => {
  test('keeps working while a search goes on, with and without a match', () => {
    const matching = <HighlightedText text="Aspen" query="as" />
    const other = <HighlightedText text="Aspen" query="asx" />

    expect(textAfterTranslation(matching, other)).toBe('Aspen')
    expect(textAfterTranslation(other, matching)).toBe('Aspen')
  })

  test('keeps working when the guild rankings are sorted by another number', () => {
    const [guild] = guildBoardBody({ page: 1, entryCount: 1, totalRows: 1 }).entries

    if (!guild) {
      throw new Error('the board has no guild')
    }

    const router = createRouter({ routeTree, history: createMemoryHistory() })

    const numbers = (order: GuildOrder) => (
      <RouterContextProvider router={router}>
        <table>
          <tbody>
            <tr>
              <NumberCells guild={{ ...guild, averageRating: 1654 }} order={order} />
            </tr>
          </tbody>
        </table>
      </RouterContextProvider>
    )

    expect(textAfterTranslation(numbers('allTime'), numbers('averageElo'))).toContain('Avg. Elo1654')
    expect(textAfterTranslation(numbers('averageElo'), numbers('allTime'))).toContain('1654')
  })

  test('keeps working while a player or guild refreshes', () => {
    const line = (status: 'updating' | 'idle' | 'failed') => (
      <UpdatedTime status={status} onRetry={() => {}} updatedText="Updated 2 h ago" hasTextBefore />
    )

    expect(textAfterTranslation(line('idle'), line('updating'))).toBe(' · Updating…')
    expect(textAfterTranslation(line('updating'), line('idle'))).toBe(' · Updated 2 h ago')
    expect(textAfterTranslation(line('updating'), line('failed'))).toContain("Couldn't update")
  })

  test('keeps working when a filter goes to an option with a flag', () => {
    const options = [
      { value: 'all', label: 'Global' },
      { value: 'us-e', label: 'US East', flag: <i>flag</i> },
    ]

    const filter = (value: string) => (
      <FilterSelect label="Region" value={value} options={options} onChange={() => {}} />
    )

    expect(textAfterTranslation(filter('all'), filter('us-e'))).toContain('flagUS East')
    expect(textAfterTranslation(filter('us-e'), filter('all'))).toContain('Global')
  })

  test('survives a text that has no element of its own', () => {
    const line = (hasStart: boolean, end: string | null) => (
      <p>
        {hasStart && <b>new </b>}
        {end}
      </p>
    )

    // put back after, so the other tests run without the net
    const { removeChild, insertBefore } = Node.prototype

    surviveTranslatedTexts(Node.prototype)

    try {
      expect(textAfterTranslation(line(false, 'old'), line(true, 'old'))).toContain('new ')
      expect(() => textAfterTranslation(line(false, 'old'), line(false, null))).not.toThrow()
    } finally {
      Object.assign(Node.prototype, { removeChild, insertBefore })
    }
  })
})
