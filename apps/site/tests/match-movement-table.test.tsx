import { describe, expect, spyOn, test } from 'bun:test'
import { act } from 'react'
import { matchPlayersOf } from '../src/components/match/match-players'
import { readMatchStory } from '../src/components/match/page/match-story'
import { MovementSection } from '../src/components/match/page/movement/MovementSection'
import { MoveTable } from '../src/components/match/page/movement/MoveTable'
import type { Measure } from '../src/components/match/page/movement/movement'
import {
  amountOf,
  amountSaid,
  isEvenPlay,
  moveKinds,
  moveWords,
  readMovement,
} from '../src/components/match/page/movement/movement'
import { readTeamHits } from '../src/components/match/page/replay/team-hits'
import { installDomRoot } from './dom'
import { readTeamKoMatch } from './match-fixtures'

const { insights, timeline } = readTeamKoMatch()
const story = readMatchStory(insights, readTeamHits(timeline))
const players = matchPlayersOf(insights)
const movement = readMovement(story, players, null)
const picked = players[1]
// somebody was out early in this match, so it opens on how often a minute
const opensOn: Measure = isEvenPlay(movement) ? 'total' : 'rate'

if (!picked) {
  throw new Error('the fixture has players')
}

const page = installDomRoot()

async function showSection(): Promise<void> {
  await act(async () => {
    page.root.render(<MovementSection story={story} players={players} picked={picked} replay={null} />)
  })
}

// the two tables: players as lines on a wide screen, as columns on a small one
function tables(): HTMLTableElement[] {
  return [...page.container.querySelectorAll('table')]
}

function textsOf(cells: Iterable<Element>): string[] {
  return [...cells].map((cell) => cell.textContent ?? '')
}

function saidOf(measure: Measure): string[][] {
  return movement.map((own) => moveKinds.map((kind) => amountSaid(amountOf(own, kind, measure), measure)))
}

// what a table says of every player, whichever way it is turned
function numbersOf(table: HTMLTableElement, isTurned: boolean): string[][] {
  const lines = [...table.querySelectorAll('tbody tr')].map((line) =>
    [...line.querySelectorAll('td')].map(
      (cell) => cell.querySelector('[aria-hidden]')?.textContent ?? cell.textContent,
    ),
  )

  return isTurned ? movement.map((_, player) => lines.map((line) => line[player])) : lines
}

async function press(words: string): Promise<void> {
  const button = [...page.container.querySelectorAll('button')].find((own) => own.textContent === words)

  if (!button) {
    throw new Error(`no button says ${words}`)
  }

  await act(async () => button.click())
}

describe('the movement table', () => {
  test('has every number of every player, on a wide screen and turned on a small one', async () => {
    window.localStorage.clear()
    await showSection()

    const [wide, small] = tables()

    expect(opensOn).toBe('rate')
    expect(numbersOf(wide, false)).toEqual(saidOf(opensOn))
    expect(numbersOf(small, true)).toEqual(saidOf(opensOn))
  })

  test('names its lines and columns for a screen reader, both ways round', async () => {
    window.localStorage.clear()
    await showSection()

    const [wide, small] = tables()
    const names = players.map(({ player }) => player.name)
    const words = moveKinds.map((kind) => moveWords[kind])
    const pictures = [...small.querySelectorAll('thead th[scope=col] img')]

    expect(textsOf(wide.querySelectorAll('thead th[scope=col]'))).toEqual(words)

    expect(textsOf(wide.querySelectorAll('tbody th[scope=row]'))).toEqual(names)
    expect(textsOf(small.querySelectorAll('tbody th[scope=row]'))).toEqual(words)
    expect(pictures.map((mark) => mark.getAttribute('alt'))).toEqual(names)

    expect(textsOf(page.container.querySelectorAll('caption'))).toEqual([
      'Movement, per minute',
      'Movement, per minute',
    ])
  })

  test('marks the picked player and nobody else', async () => {
    await showSection()

    const [wide, small] = tables()
    const marked = wide.querySelectorAll('[aria-current=true]')
    const markedSmall = small.querySelectorAll('[aria-current=true]')

    expect(textsOf(marked.values()).length).toBe(1)
    expect(marked[0]?.textContent).toBe(picked.player.name)
    expect(markedSmall.length).toBe(1)
    expect(markedSmall[0]?.querySelector('img')?.getAttribute('alt')).toBe(picked.player.name)
  })

  test('shows a dash for fast falls without the timeline, and says it in words', async () => {
    await showSection()

    const [wide] = tables()
    const fastFalls = moveKinds.indexOf('fastFalls')
    const cells = [...wide.querySelectorAll('tbody tr')].map((line) => line.querySelectorAll('td')[fastFalls])

    expect(cells.map((cell) => cell?.querySelector('[aria-hidden]')?.textContent)).toEqual(players.map(() => '–'))
    expect(cells.map((cell) => cell?.querySelector('.sr-only')?.textContent)).toEqual(players.map(() => 'not known'))
  })

  test('shows fast falls as a number once the timeline told them', async () => {
    const told = movement.map((own, index) => ({ ...own, counts: { ...own.counts, fastFalls: 7 + index } }))

    await act(async () => page.root.render(<MoveTable movement={told} measure="total" picked={picked} />))

    const [wide] = tables()
    const fastFalls = moveKinds.indexOf('fastFalls')

    expect(numbersOf(wide, false).map((line) => line[fastFalls])).toEqual(told.map((_, index) => String(7 + index)))
  })

  test('turns to counts when those are picked, and keeps the pick', async () => {
    window.localStorage.clear()
    await showSection()
    await press('Total')

    expect(numbersOf(tables()[0], false)).toEqual(saidOf('total'))
    expect(textsOf(page.container.querySelectorAll('caption'))[0]).toBe('Movement, total')

    await act(async () => page.root.render(null))
    await showSection()

    const pressed = page.container.querySelector('button[aria-pressed=true]')

    expect(pressed?.textContent).toBe('Total')
    expect(numbersOf(tables()[1], true)).toEqual(saidOf('total'))

    await press('Per minute')

    expect(numbersOf(tables()[0], false)).toEqual(saidOf('rate'))
  })

  test('follows a pick made in another tab', async () => {
    window.localStorage.clear()
    await showSection()
    window.localStorage.setItem('brawltome-match-movement', 'total')
    await act(async () => window.dispatchEvent(new Event('storage')))

    expect(numbersOf(tables()[0], false)).toEqual(saidOf('total'))
  })

  test('turns to what is picked when nothing can be stored', async () => {
    window.localStorage.clear()
    await showSection()

    const write = spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage is full')
    })

    await press('Total')
    write.mockRestore()

    expect(numbersOf(tables()[0], false)).toEqual(saidOf('total'))

    // stored again, so the next test starts from storage
    await press('Per minute')
  })
})
