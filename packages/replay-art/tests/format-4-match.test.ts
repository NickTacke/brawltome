// a whole match drawn from pre-drawn sets, run through the reader published viewers have. the match is the export's own
// fixture (`export fixture` in brawlhalla-anims): its manifest and its art groups cut down to what the match draws,
// without images or packs. the packs here show every frame of every bone the groups have, so the match draws all of its
// art. its first seconds are made up too: they show what's on the first sheets of the manifest's order
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Matrix } from '@brawltome/replay-core'
import type { AnyArtGroup, ManifestFormat4, Replay, SetSheet } from '..'
import type { ManifestArt } from '../src/format.ts'
import { installFakeCanvas, removeFakeCanvas } from './fake-canvas.ts'
import type { DrawToPack } from './pack-writer.ts'
import { writePack } from './pack-writer.ts'
import type { Reader } from './readers.ts'
import { current, readers } from './readers.ts'

const artUrl = 'https://art.test/'
const manifestUrl = 'https://brawltome.test/matches/abc/manifest.json'

const fixtureFile = join(import.meta.dir, 'fixtures', 'format-4', 'match-1v1.json')

const { manifest, groups } = JSON.parse(readFileSync(fixtureFile, 'utf8')) as {
  manifest: ManifestFormat4
  groups: Record<string, AnyArtGroup>
}

const FIRST_SHEETS = 12
const firstSheets = new Set(manifest.sheetOrder.slice(0, FIRST_SHEETS))
const arts: ManifestArt[] = [...Object.values(manifest.players), ...(manifest.objects ? [manifest.objects] : [])]

const drawOf = (name: string, spriteFrame: number): DrawToPack => ({
  name,
  spriteFrame,
  opacity: 1,
  matrix: [1, 0, 0, 1, 0, 0],
})

// sheetsShownBy are the sheets a bone's frame is drawn from, whichever group it comes from
function sheetsShownBy(art: ManifestArt, { name, spriteFrame }: DrawToPack): string[] {
  return art.art.flatMap((path) => {
    const group = groups[path]
    const row = group.bones[name] ?? []
    const piece = group.pieces[row[spriteFrame] ?? row.at(-1) ?? -1]

    return piece ? [group.sheets[piece[0]].src] : []
  })
}

function everyDrawOf(art: ManifestArt): DrawToPack[] {
  const lengths = new Map<string, number>()

  for (const path of art.art) {
    for (const [bone, row] of Object.entries(groups[path].bones)) {
      lengths.set(bone, Math.max(lengths.get(bone) ?? 0, row.length))
    }
  }

  return [...lengths].flatMap(([bone, length]) => Array.from({ length }, (_, frame) => drawOf(bone, frame)))
}

const isInFirstSheets = (art: ManifestArt, draw: DrawToPack) =>
  sheetsShownBy(art, draw).every((src) => firstSheets.has(src))

const REST_ANIMATION = 1000

function packsOf(art: ManifestArt): Array<[string, Uint8Array<ArrayBuffer>]> {
  const draws = everyDrawOf(art)
  const first = draws.filter((draw) => isInFirstSheets(art, draw))

  const start = writePack(art.startAnimations.map((index) => ({ index, frameCount: 1, frames: new Map([[0, first]]) })))

  const rest = writePack([{ index: REST_ANIMATION, frameCount: 1, frames: new Map([[0, draws]]) }])

  return [[art.start, start], ...(art.rest ? [[art.rest, rest] as [string, Uint8Array<ArrayBuffer>]] : [])]
}

const packs = new Map(arts.flatMap(packsOf))

const everySheet: SetSheet[] = Object.values(groups).flatMap((group): SetSheet[] => group.sheets)
const images = new Set(everySheet.flatMap((sheet) => [sheet.src, ...(sheet.weights ?? []).map(({ src }) => src)]))

// the pieces each look draws in REST_ANIMATION, which shows everything once. a new fixture changes them
const piecesByLook = {
  'player 1 Unarmed': 285,
  'player 1 Fists': 285,
  'player 1 Bow': 285,
  'player 2 Unarmed': 251,
  'player 2 Scythe': 251,
  'player 2 Spear': 266,
  'objects -': 403,
  'objects 0': 103,
  'objects 1': 8,
  'objects 2': 21,
  'objects 3': 20,
  'objects 4': 8,
}

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

// the reader the tests run with, set by each run of them
let reader: Reader = current

function countingContext() {
  let pieces = 0

  const context = {
    save() {},
    restore() {},
    setTransform() {},
    globalAlpha: 1,
    drawImage: () => {
      pieces += 1
    },
  }

  return { context: context as unknown as CanvasRenderingContext2D, pieces: () => pieces }
}

function piecesDrawnBy(replay: Replay): Record<string, number> {
  const drawn: Record<string, number> = {}
  const pose = { animationIndex: REST_ANIMATION, frame: 0, x: 0, y: 0 }

  for (const [slot, player] of replay.players) {
    for (const { weapon, look } of manifest.players[slot].looks) {
      const counting = countingContext()

      reader.drawPlayer(counting.context, replay, player, { ...pose, facingRight: true, weapon, look }, IDENTITY)
      drawn[`player ${slot} ${weapon}`] = counting.pieces()
    }
  }

  for (const look of replay.objects?.sets.keys() ?? []) {
    const counting = countingContext()

    const object = { index: 0, owner: null, look, matrix: IDENTITY, alpha: 1, behind: false }

    reader.drawObject(counting.context, replay, { ...pose, ...object }, IDENTITY)
    drawn[`objects ${look}`] = counting.pieces()
  }

  return drawn
}

// stubStore serves the match, but for the paths it lost, and records the paths asked for. the sheets past the first
// ones wait for release()
function stubStore(lost: string[] = []) {
  const paths: string[] = []
  let release = () => {}

  const released = new Promise<void>((resolve) => {
    release = resolve
  })

  const fetch = async (url: string): Promise<Response> => {
    if (url === manifestUrl) {
      return Response.json(manifest)
    }

    const path = url.slice(artUrl.length)
    const pack = packs.get(path)

    paths.push(path)

    if (lost.includes(path)) {
      return new Response(null, { status: 404 })
    }

    if (pack) {
      return new Response(pack)
    }

    if (path in groups) {
      return Response.json(groups[path])
    }

    if (!images.has(path)) {
      return new Response(null, { status: 404 })
    }

    if (manifest.sheetOrder.includes(path) && !firstSheets.has(path)) {
      await released
    }

    return new Response(new Blob([]))
  }

  return { fetch, release: () => release(), sheets: () => paths.filter((path) => manifest.sheetOrder.includes(path)) }
}

beforeAll(installFakeCanvas)
afterAll(removeFakeCanvas)

describe.each(readers)('a match drawn from pre-drawn sets, by %s', (_, given) => {
  beforeAll(() => {
    reader = given
  })

  test('shows something of every player on its first sheets', () => {
    for (const player of Object.values(manifest.players)) {
      const shown = everyDrawOf(player).filter((draw) => sheetsShownBy(player, draw).length > 0)

      expect(shown.some((draw) => isInFirstSheets(player, draw))).toBe(true)
    }
  })

  test('names its art as groups of its own, so their sheets load in the order playback needs them', () => {
    const sheets = everySheet.map((sheet) => sheet.src)

    expect(Object.values(groups).filter((group) => 'set' in group)).toEqual([])
    expect([...new Set(sheets)].sort()).toEqual([...manifest.sheetOrder].sort())
  })

  test('has every piece inside its sheet', () => {
    const outside = Object.entries(groups).flatMap(([path, group]) =>
      group.pieces
        .filter(([sheet, x, y, width, height]) => {
          const { w, h } = group.sheets[sheet]

          return x < 0 || y < 0 || x + width > w || y + height > h
        })
        .map((piece) => [path, piece]),
    )

    expect(outside).toEqual([])
  })

  test('is started by its first sheets alone, then loads the rest in order and draws everything', async () => {
    const store = stubStore()
    const missing: string[] = []

    const replay = await reader.loadReplay(manifestUrl, {
      baseUrl: artUrl,
      fetch: store.fetch,
      onMissing: (slot) => missing.push(slot),
    })

    const players = [...replay.players.values()]

    for (const player of players) {
      for (const animation of player.info.startAnimations) {
        expect(reader.isReady(replay, player, animation)).toBe(true)
      }

      expect(reader.isReady(replay, player, REST_ANIMATION)).toBe(false)
    }

    store.release()
    await replay.loaded

    expect(missing).toEqual([])
    expect(new Set(store.sheets().slice(0, FIRST_SHEETS))).toEqual(firstSheets)
    expect(store.sheets().slice(FIRST_SHEETS)).toEqual(manifest.sheetOrder.slice(FIRST_SHEETS))

    expect(piecesDrawnBy(replay)).toEqual(piecesByLook)
  })
})

describe('a match that loses the file with the rest of some movements', () => {
  beforeAll(() => {
    reader = current
  })

  test("a player's own: only they are missing, and the other player's art loads whole", async () => {
    const store = stubStore([manifest.players['1'].rest ?? ''])
    const missing: string[] = []

    const replay = await reader.loadReplay(manifestUrl, {
      baseUrl: artUrl,
      fetch: store.fetch,
      onMissing: (slot) => missing.push(slot),
    })

    store.release()
    await replay.loaded

    const other = replay.players.get('2')

    expect(missing).toEqual(['1'])
    expect(replay.players.get('1')?.missing).toBeInstanceOf(Error)
    expect(other?.missing).toBeUndefined()
    expect(other && reader.isReady(replay, other, REST_ANIMATION)).toBe(true)
  })

  test("the objects' own: the load fails, once every player's art has loaded whole", async () => {
    const store = stubStore([manifest.objects?.rest ?? ''])
    const missing: string[] = []

    const replay = await reader.loadReplay(manifestUrl, {
      baseUrl: artUrl,
      fetch: store.fetch,
      onMissing: (slot) => missing.push(slot),
    })

    store.release()
    await expect(replay.loaded).rejects.toThrow('HTTP 404')

    expect(missing).toEqual([])

    for (const player of replay.players.values()) {
      expect(reader.isReady(replay, player, REST_ANIMATION)).toBe(true)
    }
  })
})
