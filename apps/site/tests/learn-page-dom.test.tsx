import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { act, useState } from 'react'
import type { LearnSearch } from '../src/components/learn/learn-choice'
import { installDomRoot } from './dom'

const combos = [
  { id: 'sword-one', weapon: 'Sword', inputs: ['dlight', 'jump', 'gravity cancel', 'nlight'], trueAt: [0, 150] },
  { id: 'hammer-one', weapon: 'Hammer', inputs: ['dlight', 'slight'], trueAt: [0, 60] },
  { id: 'sword-two', weapon: 'Sword', inputs: ['dlight', 'dair'], trueAt: [60, 150] },
]

const page = installDomRoot({ url: 'http://localhost/learn' })
let picked: LearnSearch[]

beforeEach(() => {
  picked = []

  // no combo ever comes in, as only the page around the player is looked at
  spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(() => new Promise<Response>(() => {}), { preconnect: () => {} }),
  )
})

afterEach(() => {
  mock.restore()
})

async function open(asked: LearnSearch = {}): Promise<void> {
  const { LearnPage } = await import('../src/components/learn/LearnPage')

  // the address, as the route keeps it
  function Learn() {
    const [search, setSearch] = useState(asked)

    const onPick = (next: LearnSearch) => {
      picked.push(next)
      setSearch(next)
    }

    return <LearnPage gameUrl="http://game.test/" combos={combos} search={search} onPick={onPick} />
  }

  await act(async () => page.root.render(<Learn />))
}

function button(text: string): HTMLButtonElement {
  const found = [...page.container.querySelectorAll('button')].find(({ textContent }) => textContent?.startsWith(text))

  if (!found) {
    throw new Error(`no button ${text}`)
  }

  return found
}

const click = (text: string) => act(async () => button(text).click())
const rows = () => [...page.container.querySelectorAll<HTMLElement>('[data-combo]')].map(({ dataset }) => dataset.combo)
const isCurrent = (text: string) => button(text).getAttribute('aria-current') === 'true'
const hasChoice = (label: string) => page.container.querySelector(`fieldset[aria-label="${label}"]`) !== null

const chosen = (label: string) =>
  page.container.querySelector(`fieldset[aria-label="${label}"] [aria-pressed="true"]`)?.textContent

describe('the learn page', () => {
  test('has one player, and the combos of the open weapon in the order of the files', async () => {
    await open()

    expect(page.container.querySelectorAll('canvas')).toHaveLength(1)
    expect(chosen('Weapon')).toBe('Sword2')
    expect(rows()).toEqual(['sword-one', 'sword-two'])
    expect(isCurrent('dLightjumpGCnLight')).toBe(true)
  })

  test('puts every combo in the address, and a tab opens the first one of its weapon', async () => {
    await open()
    await click('dLightdAir')
    expect(isCurrent('dLightdAir')).toBe(true)

    // the open tab stays on its combo
    await click('Sword')
    await click('Hammer')

    expect(picked).toEqual([{ combo: 'sword-two' }, { combo: 'hammer-one' }])
    expect(rows()).toEqual(['hammer-one'])
    expect(isCurrent('dLightsLight')).toBe(true)
  })

  test('fills the bars where a combo is true', async () => {
    await open({ combo: 'sword-two' })

    const bars = [...page.container.querySelectorAll<HTMLElement>('[data-true-range]')]

    expect(bars.map(({ style }) => [style.left, style.width])).toEqual([
      ['0%', '100%'],
      ['40%', '60%'],
    ])
  })

  test('has the training room last, with its choices only while it is open', async () => {
    await open({ combo: 'hammer-one' })

    const names = [...page.container.querySelectorAll('[aria-current]')].map(({ textContent }) => textContent)

    expect(names).toEqual(['dLightsLight', 'Training roomno combo, your pick of opponent'])
    expect(hasChoice('Opponent')).toBe(false)

    await click('Training room')

    expect(picked).toEqual([{ room: 'hammer' }])
    expect(isCurrent('Training room')).toBe(true)
    expect(chosen('Opponent')).toBe('Stands')
    expect(chosen('Damage')).toBe('0%')
    expect(page.container.querySelectorAll('canvas')).toHaveLength(1)

    await click('Hammer')
    expect(picked.at(-1)).toEqual({ combo: 'hammer-one' })
    expect(hasChoice('Opponent')).toBe(false)
  })

  test('keeps the speed when another combo is picked', async () => {
    await open()
    expect(chosen('Speed')).toBe('1x')

    await click('0.5x')
    await click('dLightdAir')

    expect(chosen('Speed')).toBe('0.5x')
    expect(chosen('Holding up and a side')).toBe('Neutral')
  })
})
