import { createHash } from 'node:crypto'

// a made-up export in the brawlhalla-anims format 3 (packages/replay-art/src/format.ts): what the replay worker
// uploads for one match, with files small enough to read

export type ArtNames = {
  groups: [string, string, string]
  map: string
  sheets: [string, string]
  packs: [string, string, string]
}

const fixedNames: ArtNames = {
  groups: [`art/${'1'.repeat(32)}.json`, `art/${'2'.repeat(32)}.json`, `art/${'3'.repeat(32)}.json`],
  map: `maps/${'4'.repeat(32)}.json`,
  sheets: ['sheets/5555555555555555.webp', 'sheets/6666666666666666.webp'],
  packs: ['anims/7777777777777777.bin', 'anims/8888888888888888.bin', 'anims/9999999999999999.bin'],
}

// a format 3 manifest naming one file of each kind for a player and the objects
export function fakeManifest(names: ArtNames = fixedNames) {
  const [playerGroup, weaponGroup, objectGroup] = names.groups
  const [background, sheet] = names.sheets
  const [playerStart, playerRest, objectStart] = names.packs

  return {
    format: 3,
    replay: 'job.replay',
    patch: '11.00',
    map: { id: 136, name: 'Big Crystal Temple', layout: names.map },
    background: { asset: background, width: 100, height: 50 },
    animations: [['a__Imugi', 'Idle']],
    objectAnimations: [],
    start: { from: 375, to: 600 },
    sheetOrder: [sheet, background],
    players: {
      '1': {
        slot: 1,
        name: 'Alpha',
        legend: { id: 65, name: 'IMUGI' },
        look: { skin: 0, colorScheme: 0, weaponSkins: [] },
        art: [playerGroup, weaponGroup],
        start: playerStart,
        rest: playerRest,
        startAnimations: [0],
      },
    },
    objects: { art: [objectGroup], artByLook: { '-': [0] }, start: objectStart, startAnimations: [] },
    bytes: { [playerGroup]: 12, [sheet]: 16 },
  }
}

// its player in one look, drawn from both of its art groups
export function fakeManifestFormat4(names: ArtNames = fixedNames) {
  const manifest = fakeManifest(names)
  const player = manifest.players['1']
  const looks = [{ weapon: 'Fists', look: 0, art: [0, 1], swaps: [[0xff0000, 0x00ff00, 2]] }]

  return { ...manifest, format: 4, players: { '1': { ...player, looks } } }
}

const bounds = { x: -100, y: 0, width: 3000, height: 1600 }

// a stage with one floor
export const fakeLayout = {
  camera: bounds,
  killBounds: { x: -1000, y: -1000, width: 5000, height: 3600 },
  collisions: [{ fromX: 200, fromY: 900, toX: 2600, toY: 900, isSoft: false }],
  art: [],
  background: null,
}

function webp(body: string): Uint8Array {
  return new TextEncoder().encode(`RIFF\0\0\0\0WEBP${body}`)
}

function nameOf(bytes: Uint8Array): string {
  return createHash('sha1').update(bytes).digest('hex').slice(0, 16)
}

export function fakeArtExport(seed = 'one') {
  const files = new Map<string, Uint8Array>()
  const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))

  const groups = fixedNames.groups.map((path) => {
    files.set(path, json({ format: 3, sheets: [], pieces: [], bones: {}, weapons: {} }))

    return path
  }) as ArtNames['groups']

  const sheets = ['background', 'sheet'].map((body) => {
    const bytes = webp(`${body}-${seed}`)
    const path = `sheets/${nameOf(bytes)}.webp`

    files.set(path, bytes)

    return path
  }) as ArtNames['sheets']

  const packs = ['player-start', 'player-rest', 'object-start'].map((body) => {
    const bytes = new TextEncoder().encode(`${body}-${seed}`)
    const path = `anims/${nameOf(bytes)}.bin`

    files.set(path, bytes)

    return path
  }) as ArtNames['packs']

  // the map file names the background and a platform's art, so it comes after the sheets, as the worker sends it
  const [background, platform] = sheets

  const mapFile = {
    format: 3,
    mapId: 136,
    patch: '11.00',
    background: { asset: background },
    artAssets: { 'Test.Plat.png': platform },
    layout: fakeLayout,
  }

  files.set(fixedNames.map, json(mapFile))

  const manifest = fakeManifest({ groups, map: fixedNames.map, sheets, packs })

  return { files, manifest, mapPath: fixedNames.map }
}

// names its first set for a skin and its last for a class
export function fakeSetIndex(patch: string, sets: string[], format = 4) {
  return {
    format,
    drawing: 1,
    pixelsPerUnit: 1.2,
    patch,
    game: '0'.repeat(64),
    skins: { '1': sets[0], '2': 'nothing to draw' },
    weaponSkins: { '3': 'draw per look' },
    classes: { Unarmed: { Idle: { set: sets.at(-1), bones: ['a_Body'] } } },
  }
}

// in the order the worker sends them: the sets' sheets, then the three set files (a skin's with a weighted sheet, two
// of a class's with a plain one), then the merged group of the class sets, then the index naming them
export function fakeSetsExport(patch = '11.00', seed = 'one', format = 4) {
  const files = new Map<string, Uint8Array>()
  const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))

  const sheet = (body: string) => {
    const bytes = webp(`${body}-${seed}`)
    const path = `sheets/${nameOf(bytes)}.webp`

    files.set(path, bytes)

    return path
  }

  const [base, weights, plain] = [sheet('base'), sheet('weights'), sheet('plain')]

  // a set is named by its recipe, which the seed stands for
  const sets = ['skin', 'class', 'walk'].map(
    (kind) => `art/${createHash('sha256').update(`${kind}-${seed}`).digest('hex').slice(0, 32)}.json`,
  )

  const setFile = (kind: string, sheets: unknown) =>
    json({ format: 4, sheets, pieces: [], bones: {}, weapons: {}, set: { kind, drawing: 1 } })

  files.set(sets[0], setFile('skin', [{ src: base, w: 4, h: 4, bytes: 10, weights: [{ src: weights, bytes: 8 }] }]))

  files.set(sets[1], setFile('class', [{ src: plain, w: 4, h: 4, bytes: 10 }]))
  files.set(sets[2], setFile('class', [{ src: plain, w: 4, h: 4, bytes: 10 }]))

  const merge = `art/${createHash('sha256').update(`merge-${seed}`).digest('hex').slice(0, 32)}.json`
  const plainSheet = { src: plain, w: 4, h: 4, bytes: 10 }

  files.set(merge, json({ format: 4, sheets: [plainSheet, plainSheet], pieces: [], bones: {}, weapons: {} }))

  const classes = { Unarmed: { Idle: { set: sets[1], bones: ['a_Body'] }, Walk: { set: sets[2], bones: ['a_Leg'] } } }
  const index = { ...fakeSetIndex(patch, sets, format), classes, merges: { [merge]: sets.slice(1) } }
  const indexBytes = json(index)
  const indexPath = `sets/${createHash('sha256').update(indexBytes).digest('hex').slice(0, 32)}.json`

  files.set(indexPath, indexBytes)

  return { files, sets, merge, sheets: [base, weights, plain], indexPath }
}

// the layout the replay worker writes (apps/replay-worker/src/art-pack.ts)
export function packOf(files: Iterable<[string, Uint8Array]>): Uint8Array {
  const gzipped = [...files].map(([path, bytes]) => ({ path, bytes: Bun.gzipSync(new Uint8Array(bytes)) }))

  return rawPackOf(
    gzipped.map(({ path, bytes }) => [path, bytes.byteLength]),
    gzipped.map(({ bytes }) => bytes),
  )
}

export function rawPackOf(entries: unknown[], bodies: Uint8Array[], format = 1): Uint8Array {
  const index = new TextEncoder().encode(JSON.stringify({ format, files: entries }))
  const length = new Uint8Array(4)

  new DataView(length.buffer).setUint32(0, index.byteLength)

  return Buffer.concat([length, index, ...bodies])
}

// the made-up export as the worker sends it: the files other matches share, and the match's own in a pack
export function fakePackedExport(seed = 'one') {
  const { files, manifest, mapPath } = fakeArtExport(seed)
  const [cutGroup, weaponGroup] = manifest.players['1'].art
  const isOwn = (path: string) => path.startsWith('anims/') || path === cutGroup || path === weaponGroup
  const own = new Map([...files].filter(([path]) => isOwn(path)))
  const shared = new Map([...files].filter(([path]) => !isOwn(path)))
  const manifestBytes = new TextEncoder().encode(JSON.stringify(manifest))

  return { own, shared, manifest, mapPath, pack: packOf([['manifest.json', manifestBytes], ...own]) }
}
