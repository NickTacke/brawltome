import { expect, test } from 'bun:test'
import { replayName } from '../src/components/matches/upload/replay-name'

test('a replay file is named after its map', () => {
  expect(replayName("[11.02] Shrek'sSwamp (2).replay")).toBe("Shrek's Swamp")
  expect(replayName('[11.02] SmallFortressofWolves.replay')).toBe('Small Fortress of Wolves')
  expect(replayName(null)).toBe('Replay')
})
