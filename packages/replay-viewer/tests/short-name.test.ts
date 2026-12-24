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
  ['{XYZ} Bob', 'BOB'],
  ['AB=Carl', 'CAR'],
  ['AB/Carl', 'CAR'],
  // three tags are still tags
  ['a|b|c|Dude', 'DUD'],
  ['XXX[ab]c', 'CXX'],
  ['(x|y) Alex', 'ALE'],
  ['~Bobby', 'BOB'],
  ['xxxBobxxx', 'BOB'],
  // too short to have a tag
  ['A|B', 'AB'],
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
  ['ABﬆ', 'AB'],
  ['ﾒsenju', 'SEN'],
  // none of those, so it's the name as it is
  ['メロン味', 'メロン'],
  ['éèàç', 'ÉÈÀ'],
  ['🔥🔥🔥🔥', '🔥🔥🔥'],
  // a letter that is two as a capital
  ['ßß', 'SSS'],
  ['', ''],
])('%s is %s over a player', (name, short) => {
  expect(shortNameOf(name)).toBe(short)
})
