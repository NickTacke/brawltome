// the files only one match draws with, sent as one object: its manifest, the art groups cut down for it and its
// animation packs. the api reads it (packages/modules/replays/domain/art/art-pack.ts, which describes the layout)
// and serves the files out of it

const PACK_FORMAT = 1
const LENGTH_BYTES = 4

export type PackFile = { path: string; bytes: Uint8Array<ArrayBuffer> }

export function writeArtPack(manifest: Uint8Array<ArrayBuffer>, files: PackFile[]): Uint8Array {
  const packed = [{ path: 'manifest.json', bytes: manifest }, ...files].map(({ path, bytes }) => ({
    path,
    gzipped: Bun.gzipSync(bytes, { level: 9 }),
  }))

  const entries = packed.map(({ path, gzipped }) => [path, gzipped.byteLength])
  const index = new TextEncoder().encode(JSON.stringify({ format: PACK_FORMAT, files: entries }))
  const length = new Uint8Array(LENGTH_BYTES)

  new DataView(length.buffer).setUint32(0, index.byteLength)

  return Buffer.concat([length, index, ...packed.map(({ gzipped }) => gzipped)])
}
