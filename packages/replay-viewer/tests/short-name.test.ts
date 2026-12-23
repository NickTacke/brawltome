import { expect, test } from 'bun:test'
import { shortNameOf } from '../src/short-name'

test.each([
  ['Cavalo Silva', 'CAV'],
  ['TTM | HAKAI', 'HAK'],
  ['A|B| el dio', 'ELD'],
  ['P1', 'P1'],
  // nothing after the tag, so the tag is all there is
  ['TTM |', 'TTM'],
  ['🔥🔥🔥🔥', '🔥🔥🔥'],
])('%s is %s over a player', (name, short) => {
  expect(shortNameOf(name)).toBe(short)
})
