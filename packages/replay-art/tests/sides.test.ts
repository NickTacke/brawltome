// a player whose skin has other eyes on each side: what they show facing right and left, on a tiny synthetic store.
// the player's own group draws them whole, and the sides' group has rows for what their other side shows instead
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { PlayerPose, Replay } from '..'
import type { ArtGroup, Manifest } from '../src/format.ts'
import { sideName } from '../src/format.ts'
import { installFakeCanvas, removeFakeCanvas } from './fake-canvas.ts'
import { writePack } from './pack-writer.ts'
import type { Reader } from './readers.ts'
import { current, published } from './readers.ts'

const artUrl = 'https://art.test/'
const manifestUrl = 'https://brawltome.test/matches/abc/manifest.json'

const ownPath = 'art/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json'
const sidesPath = 'art/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.json'
const startPackPath = 'anims/1111111111111111.bin'
const restPackPath = 'anims/2222222222222222.bin'
const ownSheet = 'sheets/3333333333333333.webp'
const sidesSheet = 'sheets/4444444444444444.webp'
const lateSidesSheet = 'sheets/5555555555555555.webp'

const EYES = 0
const HAND = 1
const MIRRORED_EYES = 2
const LATE_EYES = 3

// each piece is told apart by where it is on its sheet
const EYES_X = 0
const HAND_X = 10
const OTHER_EYES_X = 20
const KATAR_EYES_X = 30
const LATE_EYES_X = 40
const KATAR_HAND_X = 50

const pieceAt = (sheet: number, x: number): ArtGroup['pieces'][number] => [sheet, x, 0, 8, 8, 0, 0, 8, 8]

const ownGroup: ArtGroup = {
  format: 3,
  sheets: [{ src: ownSheet, w: 64, h: 8, bytes: 100 }],
  pieces: [pieceAt(0, EYES_X), pieceAt(0, HAND_X)],
  bones: { a_Eyes: [0, 0], a_Hand: [1] },
  weapons: {},
}

const sidesGroup: ArtGroup = {
  format: 3,
  sheets: [
    { src: sidesSheet, w: 64, h: 8, bytes: 30 },
    { src: lateSidesSheet, w: 64, h: 8, bytes: 5 },
  ],
  pieces: [pieceAt(0, OTHER_EYES_X), pieceAt(0, KATAR_EYES_X), pieceAt(1, LATE_EYES_X), pieceAt(0, KATAR_HAND_X)],
  bones: { 'a_Eyes@left': [0, 2], 'a_Eyes@right-mirrored': [0], 'a_Hand@left': [-1] },
  weapons: { Katar: { 'a_Eyes@left': [1, 2], 'a_Hand@right': [3] } },
}

const drawOf = (name: string, spriteFrame = 0, scaleX = 1) => ({
  name,
  spriteFrame,
  opacity: 1,
  matrix: [scaleX, 0, 0, 1, 0, 0],
})

const oneFrame = (index: number, draw: ReturnType<typeof drawOf>) => ({
  index,
  frameCount: 1,
  frames: new Map([[0, [draw]]]),
})

const startPack = writePack([
  oneFrame(EYES, drawOf('a_Eyes')),
  oneFrame(HAND, drawOf('a_Hand')),
  oneFrame(MIRRORED_EYES, drawOf('a_Eyes', 0, -1)),
])

const restPack = writePack([oneFrame(LATE_EYES, drawOf('a_Eyes', 1))])

const player = {
  slot: 1,
  name: 'Player',
  legend: { id: 3, name: 'Bodvar' },
  look: { skin: 0, colorScheme: 0, weaponSkins: [] },
  art: [ownPath],
  start: startPackPath,
  rest: restPackPath,
  startAnimations: [EYES, HAND, MIRRORED_EYES],
  sides: { art: sidesPath, bytes: { [sidesPath]: 7, [sidesSheet]: 30, [lateSidesSheet]: 5 } },
}

const looks = ['Unarmed', 'Katar'].map((weapon) => ({ weapon, art: [0], swaps: [] }))

// the sizes the manifest gives the match's files, and the sides'
const OWN_BYTES = 111
const SIDES_BYTES = 42

const manifestOf = (format: 3 | 4) =>
  ({
    format,
    replay: 'match.replay',
    patch: '11.02',
    map: { id: 135, name: 'Demon Island', layout: 'maps/66666666666666666666666666666666.json' },
    animations: [],
    objectAnimations: [],
    start: { from: 0, to: 94 },
    sheetOrder: [ownSheet, sidesSheet, lateSidesSheet],
    players: { '1': format === 4 ? { ...player, looks } : player },
    bytes: { [ownPath]: 9, [startPackPath]: 1, [restPackPath]: 1, [ownSheet]: 100 },
  }) as unknown as Manifest

// stubStore serves the store. a path in missing answers 404, and the late sheet only comes once release is called
function stubStore(manifest: Manifest, missing: string[] = []) {
  const paths: string[] = []
  let release = () => {}

  const released = new Promise<void>((resolve) => {
    release = resolve
  })

  const files = new Map<string, () => Response | Promise<Response>>([
    [ownPath, () => Response.json(ownGroup)],
    [sidesPath, () => Response.json(sidesGroup)],
    [startPackPath, () => new Response(startPack)],
    [restPackPath, () => new Response(restPack)],
    [ownSheet, () => new Response(new Blob(['own']))],
    [sidesSheet, () => new Response(new Blob(['sides']))],
    [lateSidesSheet, () => released.then(() => new Response(new Blob(['late'])))],
  ])

  const fetch = async (url: string): Promise<Response> => {
    if (url === manifestUrl) {
      return Response.json(manifest)
    }

    const path = url.slice(artUrl.length)
    const file = missing.includes(path) ? undefined : files.get(path)

    paths.push(path)

    return (await file?.()) ?? new Response(null, { status: 404 })
  }

  return { fetch, paths, release }
}

async function loaded(reader: Reader = current, format: 3 | 4 = 3): Promise<Replay> {
  const store = stubStore(manifestOf(format))
  const replay = await reader.loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

  store.release()
  await replay.loaded

  return replay
}

function playerIn(replay: Replay) {
  const found = replay.players.get('1')

  if (!found) {
    throw new Error('expected player 1 in the replay')
  }

  return found
}

// piecesDrawn is where on its sheet each piece of a pose is
function piecesDrawn(replay: Replay, pose: Partial<PlayerPose>, reader: Reader = current): number[] {
  const drawn: number[] = []

  const context = {
    save() {},
    restore() {},
    setTransform() {},
    globalAlpha: 1,
    drawImage: (_sheet: unknown, x: number) => drawn.push(x),
  } as unknown as CanvasRenderingContext2D

  const whole = { animationIndex: EYES, frame: 0, facingRight: true, x: 0, y: 0, weapon: 'Unarmed', ...pose }

  reader.drawPlayer(context, replay, playerIn(replay), whole, [1, 0, 0, 1, 0, 0])

  return drawn
}

beforeAll(installFakeCanvas)
afterAll(removeFakeCanvas)

test('names a bone in a view as the export does', () => {
  expect(sideName('a_Eyes', { facingRight: true, isMirrored: false })).toBe('a_Eyes@right')
  expect(sideName('a_Eyes', { facingRight: false, isMirrored: false })).toBe('a_Eyes@left')
  expect(sideName('a_Eyes', { facingRight: true, isMirrored: true })).toBe('a_Eyes@right-mirrored')
  expect(sideName('a_Eyes', { facingRight: false, isMirrored: true })).toBe('a_Eyes@left-mirrored')
})

describe.each([3, 4] as const)('a player with sides in format %p', (format) => {
  test('shows their other eyes while they face left', async () => {
    const replay = await loaded(current, format)

    expect(piecesDrawn(replay, { facingRight: true })).toEqual([EYES_X])
    expect(piecesDrawn(replay, { facingRight: false })).toEqual([OTHER_EYES_X])
  })

  test("shows them the other way round where the animation's own matrix mirrors the bone", async () => {
    const replay = await loaded(current, format)

    expect(piecesDrawn(replay, { animationIndex: MIRRORED_EYES, facingRight: true })).toEqual([OTHER_EYES_X])
    expect(piecesDrawn(replay, { animationIndex: MIRRORED_EYES, facingRight: false })).toEqual([EYES_X])
  })

  test("shows the held weapon skin's side", async () => {
    const replay = await loaded(current, format)

    expect(piecesDrawn(replay, { facingRight: false, weapon: 'Katar' })).toEqual([KATAR_EYES_X])
    expect(piecesDrawn(replay, { facingRight: true, weapon: 'Katar' })).toEqual([EYES_X])
  })

  test('shows a side only one weapon skin has while they hold that weapon', async () => {
    const replay = await loaded(current, format)

    expect(piecesDrawn(replay, { animationIndex: HAND, facingRight: true, weapon: 'Katar' })).toEqual([KATAR_HAND_X])
    expect(piecesDrawn(replay, { animationIndex: HAND, facingRight: true })).toEqual([HAND_X])
  })

  test('shows nothing where a side has a row without a piece', async () => {
    const replay = await loaded(current, format)

    expect(piecesDrawn(replay, { animationIndex: HAND, facingRight: true })).toEqual([HAND_X])
    expect(piecesDrawn(replay, { animationIndex: HAND, facingRight: false })).toEqual([])
  })
})

type Counted = { loaded: number; total: number }

// loadCounting loads the match and gives its last progress, and the files asked for
async function loadCounting(reader: Reader): Promise<{ counted?: Counted; paths: string[] }> {
  const store = stubStore(manifestOf(3))
  let counted: Counted | undefined

  const replay = await reader.loadReplay(manifestUrl, {
    baseUrl: artUrl,
    fetch: store.fetch,
    onProgress: ({ loaded, total }) => {
      counted = { loaded, total }
    },
  })

  store.release()
  await replay.loaded

  return { counted, paths: store.paths }
}

describe('beside the reader published viewers bundle', () => {
  test('shows the other eyes, where that one goes on drawing both sides the same', async () => {
    const facingLeft = { facingRight: false }

    expect(piecesDrawn(await loaded(), facingLeft)).toEqual([OTHER_EYES_X])
    expect(piecesDrawn(await loaded(published), facingLeft, published)).toEqual([EYES_X])
  })

  test("counts and loads the sides' files, which that one never asks for", async () => {
    const now = await loadCounting(current)
    const before = await loadCounting(published)

    expect(now.counted).toEqual({ loaded: OWN_BYTES + SIDES_BYTES, total: OWN_BYTES + SIDES_BYTES })
    expect(now.paths).toContain(sidesPath)
    expect(before.counted).toEqual({ loaded: OWN_BYTES, total: OWN_BYTES })
    expect(before.paths).not.toContain(sidesPath)
  })
})

describe('loading sides', () => {
  test('has both facings of the first seconds when loadReplay resolves', async () => {
    const store = stubStore(manifestOf(3))
    const replay = await current.loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

    expect(store.paths).toContain(sidesSheet)
    expect(piecesDrawn(replay, { facingRight: false })).toEqual([OTHER_EYES_X])

    store.release()
    await replay.loaded
  })

  test('is ready only once both facings can be drawn', async () => {
    const store = stubStore(manifestOf(3))
    const replay = await current.loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

    // the own sheet is there and the sides' late one isn't
    await Bun.sleep(5)

    expect(playerIn(replay).animations.has(LATE_EYES)).toBe(true)
    expect(piecesDrawn(replay, { animationIndex: LATE_EYES, facingRight: true })).toEqual([EYES_X])
    expect(current.isReady(replay, playerIn(replay), LATE_EYES)).toBe(false)

    store.release()
    await replay.loaded

    expect(current.isReady(replay, playerIn(replay), LATE_EYES)).toBe(true)
    expect(piecesDrawn(replay, { animationIndex: LATE_EYES, facingRight: false })).toEqual([LATE_EYES_X])
  })

  describe.each([3, 4] as const)('that fail in format %p', (format) => {
    test.each([sidesPath, sidesSheet, lateSidesSheet])('draws both sides the same without %p', async (lost) => {
      const store = stubStore(manifestOf(format), [lost])
      const replay = await current.loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

      store.release()
      await replay.loaded

      expect(playerIn(replay).missing).toBeUndefined()

      for (const animationIndex of [EYES, MIRRORED_EYES, LATE_EYES]) {
        expect(current.isReady(replay, playerIn(replay), animationIndex)).toBe(true)
        expect(piecesDrawn(replay, { animationIndex, facingRight: true })).toEqual([EYES_X])
        expect(piecesDrawn(replay, { animationIndex, facingRight: false })).toEqual([EYES_X])
      }
    })
  })

  test('does not wait for the other art once a group a format 3 match needs has failed', async () => {
    const store = stubStore(manifestOf(3), [ownPath])

    const fetch = (url: string) => (url.endsWith(sidesPath) ? new Promise<Response>(() => {}) : store.fetch(url))

    await expect(current.loadReplay(manifestUrl, { baseUrl: artUrl, fetch })).rejects.toThrow(
      `load replay file ${artUrl}${ownPath}: HTTP 404`,
    )
  })

  test.each([null, sidesPath, { art: 3, bytes: {} }, { art: sidesPath }])(
    'refuses sides of %p in format 4',
    (sides) => {
      const manifest = manifestOf(4)

      Object.assign(manifest.players['1'], { sides })

      expect(() => current.readManifest(manifest, manifestUrl)).toThrow(
        `load replay ${manifestUrl}: manifest player 1 has sides that are not { art, bytes }`,
      )
    },
  )
})
