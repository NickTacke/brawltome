// a whole match as the export writes it from pre-drawn sets, run through the reader published viewers have. the match
// is the export's own fixture (`export fixture` in brawlhalla-anims): its manifest and art groups, without images or
// packs. the packs here show every frame of every bone the groups have, so the match draws all of its art. its first
// seconds show what's on the first sheets of the manifest's order
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AnyArtGroup, ManifestFormat4 } from '..'
import { isReady, loadReplay } from '..'
import type { ManifestArt } from '../src/format.ts'
import { installFakeCanvas, removeFakeCanvas } from './fake-canvas.ts'
import type { DrawToPack } from './pack-writer.ts'
import { writePack } from './pack-writer.ts'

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

// stubStore serves the match and records the paths asked for. the sheets past the first ones wait for release()
function stubStore() {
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

    if (pack) {
      return new Response(pack)
    }

    if (path in groups) {
      return Response.json(groups[path])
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

describe('a match drawn from pre-drawn sets', () => {
  test('shows something of every player on its first sheets', () => {
    for (const player of Object.values(manifest.players)) {
      const shown = everyDrawOf(player).filter((draw) => sheetsShownBy(player, draw).length > 0)

      expect(shown.some((draw) => isInFirstSheets(player, draw))).toBe(true)
    }
  })

  test('names its art as groups of its own, so their sheets load in the order playback needs them', () => {
    const sheets = Object.values(groups).flatMap((group) => group.sheets.map((sheet) => sheet.src))

    expect(Object.values(groups).filter((group) => 'set' in group)).toEqual([])
    expect([...new Set(sheets)].sort()).toEqual([...manifest.sheetOrder].sort())
  })

  test('is started by its first sheets alone, then loads the rest in order and draws everything', async () => {
    const store = stubStore()
    const missing: string[] = []

    const replay = await loadReplay(manifestUrl, {
      baseUrl: artUrl,
      fetch: store.fetch,
      onMissing: (slot) => missing.push(slot),
    })

    const players = [...replay.players.values()]

    for (const player of players) {
      for (const animation of player.info.startAnimations) {
        expect(isReady(replay, player, animation)).toBe(true)
      }

      expect(isReady(replay, player, REST_ANIMATION)).toBe(false)
    }

    store.release()
    await replay.loaded

    expect(missing).toEqual([])
    expect(new Set(store.sheets().slice(0, FIRST_SHEETS))).toEqual(firstSheets)
    expect(store.sheets().slice(FIRST_SHEETS)).toEqual(manifest.sheetOrder.slice(FIRST_SHEETS))

    for (const player of players) {
      for (const look of player.sets.keys()) {
        expect(isReady(replay, player, REST_ANIMATION, look)).toBe(true)
      }
    }

    for (const look of replay.objects?.sets.keys() ?? []) {
      expect(replay.objects && isReady(replay, replay.objects, REST_ANIMATION, look)).toBe(true)
    }
  })
})
