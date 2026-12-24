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
const lostPath = 'art/cccccccccccccccccccccccccccccccc.json'
const startPackPath = 'anims/1111111111111111.bin'
const restPackPath = 'anims/2222222222222222.bin'
const ownSheet = 'sheets/3333333333333333.webp'
const sidesSheet = 'sheets/4444444444444444.webp'
const closedEyesSheet = 'sheets/5555555555555555.webp'
const setEyesSheet = 'sheets/7777777777777777.webp'

const EYES = 0
const HAND = 1
const MIRRORED_EYES = 2
const CLOSED_EYES = 3

// each piece is told apart by where it is on its sheet
const EYES_X = 0
const HAND_X = 10
const OTHER_EYES_X = 20
const KATAR_EYES_X = 30
const CLOSED_EYES_X = 40
const KATAR_HAND_X = 50
const SET_CLOSED_EYES_X = 60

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
    { src: closedEyesSheet, w: 64, h: 8, bytes: 5 },
  ],
  pieces: [pieceAt(0, OTHER_EYES_X), pieceAt(0, KATAR_EYES_X), pieceAt(1, CLOSED_EYES_X), pieceAt(0, KATAR_HAND_X)],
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

const restPack = writePack([oneFrame(CLOSED_EYES, drawOf('a_Eyes', 1))])

const player = {
  slot: 1,
  name: 'Player',
  legend: { id: 3, name: 'Bodvar' },
  look: { skin: 0, colorScheme: 0, weaponSkins: [] },
  art: [ownPath],
  start: startPackPath,
  rest: restPackPath,
  startAnimations: [EYES, HAND, MIRRORED_EYES],
  sides: { art: sidesPath, bytes: { [sidesPath]: 7, [sidesSheet]: 30, [closedEyesSheet]: 5 } },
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
    sheetOrder: [ownSheet, sidesSheet, closedEyesSheet],
    players: { '1': format === 4 ? { ...player, looks } : player },
    bytes: { [ownPath]: 9, [startPackPath]: 1, [restPackPath]: 1, [ownSheet]: 100 },
  }) as unknown as Manifest

// stubStore serves the store. a path in missing answers 404, and changed has files to serve instead
function stubStore(manifest: Manifest, missing: string[] = [], changed: Record<string, () => Promise<Response>> = {}) {
  const paths: string[] = []

  const files = new Map<string, () => Response | Promise<Response>>([
    [ownPath, () => Response.json(ownGroup)],
    [sidesPath, () => Response.json(sidesGroup)],
    [startPackPath, () => new Response(startPack)],
    [restPackPath, () => new Response(restPack)],
    [ownSheet, () => new Response(new Blob(['own']))],
    [sidesSheet, () => new Response(new Blob(['sides']))],
    [closedEyesSheet, () => new Response(new Blob(['closed']))],
    ...Object.entries(changed),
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

  return { fetch, paths }
}

// setStore serves a player drawn from a set, which has their closed eyes on a sheet nothing else draws from. a set's
// sheets only load when something does
function setStore(
  sideBones: ArtGroup['bones'],
  missing: string[],
  setEyes = async () => new Response(new Blob(['set'])),
) {
  const set = {
    ...ownGroup,
    format: 4,
    set: { kind: 'skin', drawing: 1 },
    sheets: [...ownGroup.sheets, { src: setEyesSheet, w: 64, h: 8, bytes: 10 }],
    pieces: [...ownGroup.pieces, pieceAt(1, SET_CLOSED_EYES_X)],
    bones: { ...ownGroup.bones, a_Eyes: [0, 2] },
  }

  return stubStore(manifestOf(4), missing, {
    [ownPath]: async () => Response.json(set),
    [sidesPath]: async () => Response.json({ ...sidesGroup, bones: sideBones }),
    [setEyesSheet]: setEyes,
  })
}

async function loaded(reader: Reader = current, format: 3 | 4 = 3): Promise<Replay> {
  const store = stubStore(manifestOf(format))
  const replay = await reader.loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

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
  test('has the whole second side when loadReplay resolves', async () => {
    const closedEyes = Promise.withResolvers<Response>()
    const store = stubStore(manifestOf(3), [], { [closedEyesSheet]: () => closedEyes.promise })
    const loading = current.loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

    await Bun.sleep(5)
    expect(Bun.peek.status(loading)).toBe('pending')

    closedEyes.resolve(new Response(new Blob(['closed'])))

    const replay = await loading

    expect(piecesDrawn(replay, { facingRight: false })).toEqual([OTHER_EYES_X])

    await replay.loaded

    expect(piecesDrawn(replay, { animationIndex: CLOSED_EYES, facingRight: false })).toEqual([CLOSED_EYES_X])
  })

  test('rejects a replay abandoned while a side loads, and reports nothing after', async () => {
    const closedEyes = Promise.withResolvers<Response>()
    const manifest = manifestOf(4)

    // a player whose art fails would be reported missing
    Object.assign(manifest.players, { '2': { ...player, slot: 2, art: [lostPath], looks, sides: undefined } })

    const store = stubStore(manifest, [], { [closedEyesSheet]: () => closedEyes.promise })
    const abort = new AbortController()
    const missing: string[] = []

    const loading = current.loadReplay(manifestUrl, {
      baseUrl: artUrl,
      fetch: store.fetch,
      signal: abort.signal,
      onMissing: (slot) => missing.push(slot),
    })

    await Bun.sleep(5)
    abort.abort(new Error('left the page'))
    closedEyes.resolve(new Response(new Blob(['closed'])))

    await expect(loading).rejects.toThrow('left the page')
    expect(missing).toEqual([])
    expect(store.paths).not.toContain(startPackPath)
  })

  test('asks for each file once', async () => {
    const store = stubStore(manifestOf(3))
    const replay = await current.loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

    await replay.loaded

    expect(store.paths.toSorted()).toEqual([...new Set(store.paths)].toSorted())
  })

  describe.each([3, 4] as const)('that fail in format %p', (format) => {
    test.each([sidesPath, sidesSheet, closedEyesSheet])('draws both sides the same without %p', async (lost) => {
      const store = stubStore(manifestOf(format), [lost])
      const replay = await current.loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

      await replay.loaded

      expect(playerIn(replay).missing).toBeUndefined()

      for (const animationIndex of [EYES, MIRRORED_EYES, CLOSED_EYES]) {
        expect(current.isReady(replay, playerIn(replay), animationIndex)).toBe(true)
        expect(piecesDrawn(replay, { animationIndex, facingRight: true })).toEqual([EYES_X])
        expect(piecesDrawn(replay, { animationIndex, facingRight: false })).toEqual([EYES_X])
      }
    })
  })

  test('that fail are only missing for the player whose own art they are', async () => {
    const manifest = manifestOf(4)

    Object.assign(manifest.players, { '2': { ...player, slot: 2, art: [sidesPath], looks, sides: undefined } })

    const store = stubStore(manifest, [sidesSheet])
    const replay = await current.loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

    await replay.loaded

    expect(replay.players.get('2')?.missing).toBeDefined()
    expect(playerIn(replay).missing).toBeUndefined()
    expect(piecesDrawn(replay, { facingRight: false })).toEqual([EYES_X])
  })

  describe('of a player drawn from a set', () => {
    test('that fail leave the eyes they would have hidden both ways', async () => {
      const store = setStore({ 'a_Eyes@left': [0, 2], 'a_Eyes@right': [0, 2] }, [closedEyesSheet])
      const replay = await current.loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

      await replay.loaded

      expect(current.isReady(replay, playerIn(replay), CLOSED_EYES)).toBe(true)
      expect(piecesDrawn(replay, { animationIndex: CLOSED_EYES, facingRight: false })).toEqual([SET_CLOSED_EYES_X])
    })

    test('load the eyes they hide one way, and are ready once those are there', async () => {
      const setEyes = Promise.withResolvers<Response>()
      const store = setStore({ 'a_Eyes@right': [0, 2] }, [], () => setEyes.promise)
      const replay = await current.loadReplay(manifestUrl, { baseUrl: artUrl, fetch: store.fetch })

      await Bun.sleep(5)

      expect(piecesDrawn(replay, { animationIndex: CLOSED_EYES, facingRight: true })).toEqual([CLOSED_EYES_X])
      expect(current.isReady(replay, playerIn(replay), CLOSED_EYES)).toBe(false)

      setEyes.resolve(new Response(new Blob(['set'])))
      await replay.loaded

      expect(current.isReady(replay, playerIn(replay), CLOSED_EYES)).toBe(true)
      expect(piecesDrawn(replay, { animationIndex: CLOSED_EYES, facingRight: false })).toEqual([SET_CLOSED_EYES_X])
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
