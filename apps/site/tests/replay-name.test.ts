import { expect, test } from 'bun:test'
import { replayName } from '../src/components/matches/upload/replay-name'

test('a replay file is named after its map', () => {
  expect(replayName("[11.02] Shrek'sSwamp (2).replay")).toBe("Shrek's Swamp")
  expect(replayName('[11.02] SmallFortressofWolves.replay')).toBe('Small Fortress of Wolves')
  expect(replayName('[11.02] FortressoftheLions.replay')).toBe('Fortress of the Lions')
  expect(replayName("[11.02] TheTurtles'Lair.replay")).toBe("The Turtles' Lair")
})

test('a word that ends in a small one stays whole', () => {
  expect(replayName('RoofTop.replay')).toBe('Roof Top')
})

test('a file without a name of its own is a replay', () => {
  expect(replayName(null)).toBe('Replay')
  expect(replayName('[11.02] .replay')).toBe('Replay')
  expect(replayName('.replay')).toBe('Replay')
})
