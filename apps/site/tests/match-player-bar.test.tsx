import { describe, expect, mock, test } from 'bun:test'
import { act } from 'react'
import { matchPlayersOf } from '../src/components/match/match-players'
import { BarLead } from '../src/components/match/page/stats/bar/BarLead'
import { aroundOf } from '../src/components/match/page/stats/bar/sides'
import { installDomRoot } from './dom'
import { readTeamKoMatch } from './match-fixtures'

const players = matchPlayersOf(readTeamKoMatch().insights)
const picked = players[1]

if (!picked) {
  throw new Error('the fixture has players')
}

const namesOf = (group: typeof players) => group.map(({ player }) => player.name)
const { withThem, against } = aroundOf(players, picked)

describe('the sides of a match', () => {
  test('around a player are those with them and those against them, and not the player', () => {
    expect([...withThem, ...against]).toHaveLength(players.length - 1)
    expect(withThem.every(({ player }) => player.side === picked.player.side)).toBe(true)
    expect(against.every(({ player }) => player.side !== picked.player.side)).toBe(true)
    expect(against.length).toBeGreaterThan(0)
  })
})

const page = installDomRoot()
const buttons = () => [...page.container.querySelectorAll('button')]
const pressedNames = () => buttons().filter((button) => button.getAttribute('aria-pressed') === 'true')
const firstWords = (button: HTMLElement | undefined) => button?.querySelector('.truncate')?.textContent

describe('the bar that picks a player', () => {
  test('leads with the picked player, then who is with them and who is against them', async () => {
    const onPick = mock()

    await act(async () =>
      page.root.render(<BarLead players={players} picked={picked} own={undefined} onPick={onPick} />),
    )

    const expected = [picked.player.name, ...namesOf(withThem), ...namesOf(against)]

    expect(buttons().map(firstWords)).toEqual(expected)
    expect(pressedNames().map(firstWords)).toEqual([picked.player.name])
    expect(page.container.textContent).toContain('vs')
    expect(page.container.textContent?.includes('with')).toBe(withThem.length > 0)

    await act(async () => buttons().at(-1)?.click())
    expect(onPick).toHaveBeenCalledWith(against.at(-1)?.slot)
  })

  test("says which player is the visitor's own", async () => {
    const own = against[0]

    await act(async () => page.root.render(<BarLead players={players} picked={picked} own={own} onPick={mock()} />))

    const marked = buttons().filter((button) => button.textContent?.endsWith('you'))

    expect(marked.map(firstWords)).toEqual([own?.player.name])
  })
})
