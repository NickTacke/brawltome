import { describe, expect, test } from 'bun:test'
import type { ArtPack } from '../domain/art/art-pack'
import { openArtPack, readArtPack } from '../domain/art/art-pack'
import { MAX_ART_FILE_BYTES, MAX_ART_PACK_FILES } from '../domain/limits'
import { fakePackedExport, packOf, rawPackOf } from './fixtures/art'

const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))
const groupPath = `art/${'1'.repeat(32)}.json`

function reasonOf(bytes: Uint8Array): string {
  const pack = readArtPack(bytes)

  if ('reason' in pack) {
    return String(pack.reason)
  }

  const opened = openArtPack(pack)

  return 'reason' in opened ? opened.reason : 'none'
}

describe('an art pack', () => {
  test('gives back its manifest and every file, whatever buffer it lies in', () => {
    const { pack, own, manifest } = fakePackedExport()
    // an upload is often a view into a larger buffer
    const shifted = new Uint8Array(pack.byteLength + 7)

    shifted.set(pack, 7)

    const opened = openArtPack(readArtPack(shifted.subarray(7)) as ArtPack)

    expect(opened).toEqual({ manifest, files: new Map(own) })
  })

  test('is refused when it is cut short, too long or no pack at all', () => {
    const { pack } = fakePackedExport()

    expect(reasonOf(pack.subarray(0, pack.byteLength - 1))).toContain('its index names')
    expect(reasonOf(Buffer.concat([pack, new Uint8Array(1)]))).toContain('its index names')
    expect(reasonOf(new Uint8Array(2))).toContain('no index')
    expect(reasonOf(new TextEncoder().encode('not a pack'))).toContain('not one of format 1')
    expect(reasonOf(rawPackOf([], [], 2))).toContain('not one of format 1')
    expect(reasonOf(rawPackOf([[groupPath, -4]], []))).toContain('not one of format 1')
  })

  test('is refused with a file twice, too many files or no manifest', () => {
    const body = Bun.gzipSync(json({}))
    const entry = [groupPath, body.byteLength]
    const many = Array.from({ length: MAX_ART_PACK_FILES + 1 }, () => entry)

    expect(reasonOf(rawPackOf([entry, entry], [body, body]))).toContain('twice')
    expect(reasonOf(rawPackOf(many, []))).toContain(`over ${MAX_ART_PACK_FILES}`)
    expect(reasonOf(rawPackOf([entry], [body]))).toBe('the art pack has no manifest')
  })

  // sheets and map files are shared between matches, so they stay single files
  test.each([
    'sheets/5555555555555555.webp',
    `maps/${'4'.repeat(32)}.json`,
    `sets/${'4'.repeat(32)}.json`,
    '../x.json',
  ])('is refused with %s in it', (path) => {
    expect(
      reasonOf(
        packOf([
          ['manifest.json', json({})],
          [path, json({})],
        ]),
      ),
    ).toContain("not a match's own file")
  })

  test('is refused with a file that fails its own check, is not gzip or unzips too large', () => {
    const plain = json({})
    const large = Bun.gzipSync(new Uint8Array(MAX_ART_FILE_BYTES + 1))

    expect(reasonOf(packOf([['anims/7777777777777777.bin', json({})]]))).toContain('holds bytes whose sha1')
    expect(reasonOf(rawPackOf([[groupPath, plain.byteLength]], [plain]))).toContain('is not gzip')
    expect(reasonOf(rawPackOf([[groupPath, large.byteLength]], [large]))).toContain('is not gzip, or over')
  })
})
