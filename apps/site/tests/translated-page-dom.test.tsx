import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { GuildOrder } from '../src/components/guilds/guild-board-search'
import { NumberCells } from '../src/components/guilds/NumberCells'
import { HighlightedText } from '../src/components/search/HighlightedText'
import { routeTree } from '../src/routeTree.gen'
import { guildBoardBody } from './ranking-fixtures'

// what a browser does to the page it translates: each text moves into an element of its own
function translate(node: Node): void {
  for (const child of node.childNodes) {
    if (child.nodeType !== Node.TEXT_NODE) {
      translate(child)
      continue
    }

    const translated = document.createElement('font')

    child.replaceWith(translated)
    translated.append(child)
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
        <NumberCells guild={{ ...guild, averageRating: 1654 }} order={order} />
      </RouterContextProvider>
    )

    expect(textAfterTranslation(numbers('allTime'), numbers('averageElo'))).toContain('Avg. Elo1654')
    expect(textAfterTranslation(numbers('averageElo'), numbers('allTime'))).toContain('1654')
  })
})
