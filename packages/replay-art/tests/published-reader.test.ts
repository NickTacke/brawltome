import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// partner sites run @brawltome/replay-viewer 0.3.0 and later, which bundle this package's src as it was at the
// replay-viewer-v0.3.0 tag (then packages/replay-player/src). tests/published-reader/ is that reader, and the format 4
// tests run with it as well as with src, so any art the writer stores still passes the reader every published viewer
// has. src has moved on from it: format.ts gained the types of a level's movements, which leave no trace in the
// JavaScript a viewer bundles, and load.ts no longer gives up on everyone's art when one file of movements is lost. it
// has also learned of the players' heads (portraits.ts), which that reader passes over, and draw.ts of an object in the
// level's colour, which it never hands over, and of smaller copies of the sheets (smaller-sheets.ts), which it draws
// without. and it has learned of the sides of a player who isn't the same on both (sides.ts, read.ts, placement.ts,
// draw.ts and load.ts), whom that reader draws as if they were, and of such a sidekick (draw.ts), likewise. load.ts can
// also load sheets on demand
const publishedReader: Record<string, string> = {
  'compose-sheet.ts': '0901464b4afd22f0',
  'compose.ts': '6ba5790d8b231150',
  'draw.ts': 'cf328f2e42bfc05b',
  'format.ts': '8760993c79598988',
  'groups.ts': 'bb5a257c701b5b17',
  'load.ts': '81961b34720dd7c6',
  'map-art.ts': 'fa617cba16b4be74',
  'pack.ts': '4010dc72f9e71d2c',
  'placement.ts': '496f836474f43236',
  'read.ts': '5a2695cd4d63c5d1',
}

const published = join(import.meta.dir, 'published-reader')

function hashOf(file: string): string {
  const bytes = readFileSync(join(published, file))
  const hash = createHash('sha256').update(bytes).digest('hex')

  return hash.slice(0, 16)
}

test('tests/published-reader is still the reader of the replay-viewer-v0.3.0 tag', () => {
  // each file is `git show replay-viewer-v0.3.0:packages/replay-player/src/<file>`; index.ts names what the tests call
  const changed = Object.keys(publishedReader).filter((file) => hashOf(file) !== publishedReader[file])

  expect(changed).toEqual([])
})
