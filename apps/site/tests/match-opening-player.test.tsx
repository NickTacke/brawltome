import { describe, expect, test } from 'bun:test'
import { act } from 'react'
import { matchPlayersOf } from '../src/components/match/match-players'
import type { KnownPlayers } from '../src/components/match/opening-player'
import { openingPlayerOf, ownPlayerOf } from '../src/components/match/opening-player'
import { usePickedPlayer } from '../src/components/match/use-picked-player'
import { installDomRoot } from './dom'
import { readTeamKoMatch } from './match-fixtures'

const { insights } = readTeamKoMatch()
const players = matchPlayersOf(insights)
// who a match opens on with nobody known, and somebody else
const first = players.find(({ player }) => !player.isWinner)
const second = players.find((entry) => entry !== first)

if (!first || !second || first.player.brawlhallaId === null || second.player.brawlhallaId === null) {
  throw new Error('the fixture has players with their ids')
}

const firstSlot = first.slot
const firstId = first.player.brawlhallaId
const secondId = second.player.brawlhallaId
const strangerId = Math.max(...players.map(({ player }) => player.brawlhallaId ?? 0)) + 1

const nobodyKnown: KnownPlayers = { ownId: null, cameFromId: null, isFinal: true }
const knowing = (known: Partial<KnownPlayers>): KnownPlayers => ({ ...nobodyKnown, ...known })

describe('the player a match opens on', () => {
  test('is the first who lost when nobody is known, and the first of all where nobody did', () => {
    const undecided = players.map((entry) => ({ ...entry, player: { ...entry.player, isWinner: true } }))

    expect(openingPlayerOf(players, nobodyKnown)).toBe(first)
    expect(openingPlayerOf(undecided, nobodyKnown)).toBe(undecided[0])
  })

  test('is the one whose page the visitor came from', () => {
    expect(openingPlayerOf(players, knowing({ cameFromId: secondId }))).toBe(second)
  })

  test("is the visitor's own player before the one they came from", () => {
    expect(openingPlayerOf(players, knowing({ ownId: secondId, cameFromId: firstId }))).toBe(second)
    expect(openingPlayerOf(players, knowing({ ownId: firstId, cameFromId: secondId }))).toBe(first)
  })

  test('is nobody who did not play in it', () => {
    expect(openingPlayerOf(players, knowing({ ownId: strangerId, cameFromId: secondId }))).toBe(second)
    expect(openingPlayerOf(players, knowing({ ownId: strangerId, cameFromId: strangerId }))).toBe(first)
    expect(ownPlayerOf(players, knowing({ ownId: strangerId }))).toBeUndefined()
  })
})

const page = installDomRoot()
const stillReading = knowing({ isFinal: false })

function Harness({ known }: { known: KnownPlayers }) {
  const { picked, own, pick, settle } = usePickedPlayer(insights, known)

  return (
    <div>
      <output data-picked>{picked?.slot}</output>
      <output data-own>{own?.slot}</output>
      <button type="button" data-pick onClick={() => pick(firstSlot)} />
      <button type="button" data-see onClick={settle} />
    </div>
  )
}

const show = (known: KnownPlayers) => act(async () => page.root.render(<Harness known={known} />))
const press = (name: string) => act(async () => page.container.querySelector<HTMLElement>(`[data-${name}]`)?.click())
const shownOf = (name: string) => page.container.querySelector(`[data-${name}]`)?.textContent
const pickedSlot = () => Number(shownOf('picked'))

describe('the picked player of a match page', () => {
  test('follows the account when it comes late', async () => {
    await show(stillReading)
    expect(pickedSlot()).toBe(first.slot)

    await show(knowing({ ownId: secondId }))
    expect(pickedSlot()).toBe(second.slot)
    expect(Number(shownOf('own'))).toBe(second.slot)
  })

  test('stays what the visitor picked when the account comes after it', async () => {
    await show(stillReading)
    await press('pick')
    await show(knowing({ ownId: secondId }))

    expect(pickedSlot()).toBe(first.slot)
    expect(Number(shownOf('own'))).toBe(second.slot)
  })

  test('still follows the account when the player was seen before it was read', async () => {
    await show(stillReading)
    await press('see')
    await show(knowing({ ownId: secondId }))

    expect(pickedSlot()).toBe(second.slot)
  })

  test('stays once it was seen with the account read, whatever is learned after', async () => {
    await show(nobodyKnown)
    await press('see')
    await show(knowing({ ownId: secondId, cameFromId: secondId }))

    expect(pickedSlot()).toBe(first.slot)
  })
})
