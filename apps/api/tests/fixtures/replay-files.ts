import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// a new file each time: the api only reads the first two bytes of an upload, the zlib header of a replay
export function replayBytes(): Uint8Array<ArrayBuffer> {
  const bytes = crypto.getRandomValues(new Uint8Array(40))

  bytes[0] = 0x78
  bytes[1] = 0xda

  return bytes
}

// a real anonymised ranked 1v1, shared with the match-insights module's tests
export function realLine(): string {
  const path = resolve(import.meta.dir, '../../../../packages/modules/match-insights/tests/fixtures/duel-a.line.gz')

  return new TextDecoder().decode(Bun.gunzipSync(readFileSync(path)))
}
