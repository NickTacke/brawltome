// writes one H.264 track as an mp4 whose index comes first, so it plays while it still downloads

export type Mp4Frame = { data: Uint8Array<ArrayBuffer>; timeUs: number; isKey: boolean }

export type Mp4Track = {
  width: number
  height: number
  fps: number
  // the encoder's decoder settings (avcC), from its first output
  settings: Uint8Array
  // in the order the encoder gave them
  frames: Mp4Frame[]
}

// ticks a frame lasts; the track counts in fps * ticksPerFrame a second, so every frame time is whole
const ticksPerFrame = 512
const movieTimescale = 1000
const identityMatrix = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000]

const u16 = (value: number) => [(value >>> 8) & 255, value & 255]
const u32 = (value: number) => [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]
const textBytes = (text: string) => new TextEncoder().encode(text)
const zeros = (count: number) => new Array<number>(count).fill(0)

function join(parts: Array<ArrayLike<number>>): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(parts.reduce((total, part) => total + part.length, 0))
  let at = 0

  for (const part of parts) {
    bytes.set(part, at)
    at += part.length
  }

  return bytes
}

function box(name: string, ...parts: Array<ArrayLike<number>>): Uint8Array<ArrayBuffer> {
  const content = join(parts)

  return join([u32(content.length + 8), textBytes(name), content])
}

const fullBox = (name: string, flags: number, ...parts: Array<ArrayLike<number>>) => box(name, u32(flags), ...parts)

// a table of 32-bit rows after its length
const table = (name: string, rows: number[][], version = 0) =>
  fullBox(name, version * 0x1000000, u32(rows.length), join(rows.map((row) => join(row.map(u32)))))

// neighbours with the same value become one row of count and value
function runsOf(values: number[]): number[][] {
  const runs: number[][] = []

  for (const value of values) {
    const last = runs.at(-1)

    if (last?.[1] === value) {
      last[0] = (last[0] ?? 0) + 1
    } else {
      runs.push([1, value])
    }
  }

  return runs
}

function sampleEntry({ width, height, settings }: Mp4Track): Uint8Array<ArrayBuffer> {
  return box(
    'avc1',
    [...zeros(6), ...u16(1), ...zeros(16), ...u16(width), ...u16(height)],
    [...u32(0x480000), ...u32(0x480000), ...zeros(4), ...u16(1), ...zeros(32), ...u16(24), 255, 255],
    box('avcC', settings),
    // BT.709 in limited range
    box('colr', [110, 99, 108, 120], u16(1), u16(1), u16(1), [0]),
  )
}

function sampleTable(track: Mp4Track, firstByte: number): Uint8Array<ArrayBuffer> {
  const { frames, fps } = track
  const shownAt = frames.map(({ timeUs }) => Math.round((timeUs * fps) / 1e6) * ticksPerFrame)
  const offsets = shownAt.map((ticks, index) => ticks - index * ticksPerFrame)
  const keys = frames.flatMap(({ isKey }, index) => (isKey ? [[index + 1]] : []))

  return box(
    'stbl',
    fullBox('stsd', 0, u32(1), sampleEntry(track)),
    table('stts', [[frames.length, ticksPerFrame]]),
    // only frames shown in another order than they are decoded need it
    ...(offsets.some((offset) => offset !== 0) ? [table('ctts', runsOf(offsets), 1)] : []),
    table('stss', keys),
    table('stsc', [[1, frames.length, 1]]),
    fullBox('stsz', 0, u32(0), u32(frames.length), join(frames.map(({ data }) => u32(data.length)))),
    table('stco', [[firstByte]]),
  )
}

function index(track: Mp4Track, firstByte: number): Uint8Array<ArrayBuffer> {
  const { width, height, fps, frames } = track
  const ticks = frames.length * ticksPerFrame
  const movieMs = Math.round((frames.length / fps) * movieTimescale)
  const matrix = join(identityMatrix.map(u32))
  const source = fullBox('dref', 0, u32(1), fullBox('url ', 1))

  const media = box(
    'mdia',
    fullBox('mdhd', 0, zeros(8), u32(fps * ticksPerFrame), u32(ticks), u16(0x55c4), zeros(2)),
    fullBox('hdlr', 0, zeros(4), [118, 105, 100, 101], zeros(13)),
    box('minf', fullBox('vmhd', 1, zeros(8)), box('dinf', source), sampleTable(track, firstByte)),
  )

  return box(
    'moov',
    fullBox(
      'mvhd',
      0,
      zeros(8),
      u32(movieTimescale),
      u32(movieMs),
      u32(0x10000),
      u16(0x100),
      zeros(10),
      matrix,
      zeros(24),
      u32(2),
    ),
    box(
      'trak',
      fullBox(
        'tkhd',
        3,
        zeros(8),
        u32(1),
        zeros(4),
        u32(movieMs),
        zeros(16),
        matrix,
        u32(width * 65536),
        u32(height * 65536),
      ),
      media,
    ),
  )
}

export function writeMp4(track: Mp4Track): Blob {
  const type = box('ftyp', [105, 115, 111, 109], u32(0x200), textBytes('isomiso2avc1mp41'))

  // the index says where the frames start, which depends on how long it is, and that never changes with the number
  const headerLength = type.length + index(track, 0).length + 8
  const contentLength = track.frames.reduce((total, { data }) => total + data.length, 0)
  const content = join([u32(contentLength + 8), [109, 100, 97, 116]])
  const parts = [type, index(track, headerLength), content, ...track.frames.map(({ data }) => data)]

  return new Blob(parts, { type: 'video/mp4' })
}
