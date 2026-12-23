import { expect, test } from 'bun:test'
import { shortNameOf } from '../src/short-name'

test.each([
  ['Cavalo Silva', 'CAV'],
  ['TTM | HAKAI', 'HAK'],
  ['A|B| el dio', 'ELD'],
  ['P1', 'P1'],
  // nothing after the tag, so the tag is all there is
  ['AB |', 'AB'],
  // the game's font has no ﾒ
  ['ﾒsenju', 'SEN'],
  ['Zoë', 'ZOË'],
  // the capital of one letter can be two
  ['Fuß', 'FUS'],
  ['メロン味', 'メロン'],
  ['🔥🔥🔥🔥', '🔥🔥🔥'],
])('%s is %s over a player', (name, short) => {
  expect(shortNameOf(name)).toBe(short)
})
