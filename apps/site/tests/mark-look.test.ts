import { expect, test } from 'bun:test'
import { cardPress, markPress } from '../src/components/match/page/stats/mark-look'

// outline-none also sets the line style the focus classes draw with, so beside them the ring never shows
test('a mark has a ring when the keyboard is on it', () => {
  for (const classes of [markPress, cardPress].map((look) => look.split(' '))) {
    expect(classes).toContain('focus-visible:outline-2')
    expect(classes).not.toContain('outline-none')
  }
})
