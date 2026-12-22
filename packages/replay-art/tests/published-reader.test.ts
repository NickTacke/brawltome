import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// partner sites run @brawltome/replay-viewer 0.3.0 and later, which bundle this package's src as it was at the
// replay-viewer-v0.3.0 tag (then packages/replay-player/src). while src is unchanged since then, the tests here
// test the reader every published viewer has, so any art the writer stores must pass them. format.ts has gained the
// types of a level's movements since, which leave no trace in the JavaScript a viewer bundles
const publishedReader: Record<string, string> = {
  'compose-sheet.ts': '0901464b4afd22f0',
  'compose.ts': '6ba5790d8b231150',
  'draw.ts': 'cf328f2e42bfc05b',
  'format.ts': 'fbf5aa1091a1e870',
  'groups.ts': 'bb5a257c701b5b17',
  'load.ts': '81961b34720dd7c6',
  'map-art.ts': 'fa617cba16b4be74',
  'pack.ts': '4010dc72f9e71d2c',
  'placement.ts': '496f836474f43236',
  'read.ts': '5a2695cd4d63c5d1',
}

const src = join(import.meta.dir, '..', 'src')

function hashOf(file: string): string {
  const bytes = readFileSync(join(src, file))
  const hash = createHash('sha256').update(bytes).digest('hex')

  return hash.slice(0, 16)
}

test('src is still the reader published viewers bundle', () => {
  const files = readdirSync(src)
  const changedOrAdded = files.filter((file) => !(file in publishedReader) || hashOf(file) !== publishedReader[file])
  const removed = Object.keys(publishedReader).filter((file) => !files.includes(file))

  // when this fails on purpose: copy the 0.3.0 reader into tests/published-reader/ with
  // `git show replay-viewer-v0.3.0:packages/replay-player/src/<file>`, run the format 4 tests against that copy
  // as well as src, then record the new hashes here
  expect([...changedOrAdded, ...removed]).toEqual([])
})
