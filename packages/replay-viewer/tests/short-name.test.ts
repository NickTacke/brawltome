import { expect, test } from 'bun:test'
import { shortNameOf } from '../src/short-name'

test.each([
  ['Cavalo Silva', 'CAV'],
  ['P1', 'P1'],
  // after the tag, whichever way it's written
  ['TTM | HAKAI', 'HAK'],
  ['A|B| el dio', 'ELD'],
  ['[XYZ] Bob', 'BOB'],
  ['Bob [XYZ]', 'BOB'],
  ['(x|y) Alex', 'ALE'],
  ['~Bobby', 'BOB'],
  ['xxxBobxxx', 'BOB'],
  // nothing after the tag, so the tag is all there is
  ['AB |', 'AB'],
  // too little after it, so it goes on from the start
  ['AB|CD', 'CDA'],
  // too many tags to tell which is the name
  ['Ab|cd|ef|gh|ijk', 'ABC'],
  ['The Dude', 'DUD'],
  ['Theo', 'THE'],
  // only A to Z and 0 to 9
  ['Lícia', 'LCI'],
  ['Zoë', 'ZO'],
  ['Fuß', 'FU'],
  ['ﾒsenju', 'SEN'],
  // none of those, so it's the name as it is
  ['メロン味', 'メロン'],
  ['🔥🔥🔥🔥', '🔥🔥🔥'],
  ['', ''],
])('%s is %s over a player', (name, short) => {
  expect(shortNameOf(name)).toBe(short)
})
