// takes the pictures the docs and the package readmes show, from the demo's 1v1:
// bun demo/scripts/take-stills.ts [name …]. needs the browser once: bunx playwright install chromium
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import type { Page } from 'playwright'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import type { OverlayName, ReplayAnswer, ReplayArtInput } from '../../src'
import { readReplayAnswer } from '../../src/source/replay-answer'

// parts of the stage. without a height it follows the width, so a crop keeps the stage's shape
type Crop = { left: number; top: number; width: number; height?: number }

type Size = { width: number; height: number }

type Still = {
  step?: number
  overlays?: OverlayName[]
  crop?: Crop
  isWholeStage?: boolean
  hasControls?: boolean
  state?: 'parsing' | 'drawing' | 'failed'
  // more of the demo's own query
  demo?: Record<string, string>
}

const demoDirectory = fileURLToPath(new URL('..', import.meta.url))
const stillsDirectory = fileURLToPath(new URL('../../../../apps/api/src/docs/assets/stills/', import.meta.url))
const port = 3301
// the docs' player shows the same match, and finds its art after a redraw moved it
const docsReplay = 'https://api.brawltome.app/docs/player/replay.json'
// the first three letters have to differ, for the names over the players
const standInNames = ['Alpha', 'Bravo']
const tabCount = 5
const webpQuality = 0.82
// a legend fades in over the tile that stood in for them
const fadeInMs = 500
const lateLineMs = 1000

// the steps from 1907 on are one hit, so the overlays show the same moment
const hitCrop: Crop = { left: 0.33, top: 0.38, width: 0.42 }

// the middle of the stage, where the viewer says why there is no match yet
const messageCrop: Crop = { left: 0.2, top: 0.15, width: 0.6 }

// a replay that failed for good has a lower frame, which the players and the line fill
const failedCrop: Crop = { left: 0.2, top: 0, width: 0.6, height: 1 }

// the start of the bar, with some of the stage over it
const barCrop: Crop = { left: 0, top: 0.5, width: 0.5 }

const stills: Record<string, Still> = {
  viewer: { step: 1910, hasControls: true },
  'viewer-air': { step: 2200, hasControls: true },
  hud: { step: 3300, crop: { left: 0.4, top: 0, width: 0.6 } },
  names: { step: 4060, overlays: ['names'], crop: { left: 0.3, top: 0.28, width: 0.46 } },
  knockouts: { step: 3640, overlays: ['knockouts'], crop: { left: 0.2, top: 0, width: 0.6 } },
  inputs: { step: 6178, overlays: ['inputs'], crop: { left: 0, top: 0.24, width: 0.76 } },
  trail: { step: 2300, overlays: ['trail'], crop: { left: 0.1, top: 0.24, width: 0.56 } },
  path: { step: 8700, overlays: ['path'], crop: { left: 0, top: 0.06, width: 0.76 } },
  hitboxes: { step: 1909, overlays: ['hitboxes'], crop: hitCrop },
  hurtboxes: { step: 1909, overlays: ['hurtboxes'], crop: hitCrop },
  launches: { step: 1913, overlays: ['launches'], crop: hitCrop },
  stun: { step: 1913, overlays: ['stun'], crop: hitCrop },
  stage: { step: 5500, overlays: ['stage'], isWholeStage: true },
  'camera-game': { step: 2200 },
  'camera-stage': { step: 2200, isWholeStage: true },
  'off-screen': { step: 3590, crop: { left: 0.32, top: 0, width: 0.68 } },
  'tint-respawn': { step: 5402, crop: { left: 0.41, top: 0.33, width: 0.32 } },
  'tint-dodge': { step: 560, crop: { left: 0.46, top: 0.36, width: 0.32 } },
  'tint-hit': { step: 1908, crop: { left: 0.31, top: 0.42, width: 0.32 } },
  'tint-jumps': { step: 2700, crop: { left: 0.17, top: 0.42, width: 0.32 } },
  markers: { step: 2900, hasControls: true, crop: barCrop, demo: { markers: '1910:Axe hit,3592:KO:#e66767' } },
  buttons: { step: 3420, hasControls: true, crop: barCrop, demo: { buttons: '' } },
  colours: { step: 2900, hasControls: true, crop: barCrop, demo: { theme: 'cream' } },
  parsing: { state: 'parsing', crop: barCrop },
  drawing: { state: 'drawing', crop: messageCrop },
  failed: { state: 'failed', crop: failedCrop },
}

async function readArt(): Promise<ReplayArtInput> {
  const response = await fetch(docsReplay)
  const replay = response.ok ? readReplayAnswer(await response.json()) : undefined

  if (replay?.state !== 'ready' || !replay.art) {
    throw new Error(`take the stills: ${docsReplay} has no art, status ${response.status}`)
  }

  return replay.art
}

// the match is a real one, so the players get stand-in names
async function readReplay(): Promise<ReplayAnswer> {
  const file = await Bun.file(new URL('../public/duel.replay.json.gz', import.meta.url)).arrayBuffer()
  const replay = readReplayAnswer(JSON.parse(gunzipSync(new Uint8Array(file)).toString('utf8')))

  if (replay?.state !== 'ready') {
    throw new Error('take the stills: the duel fixture is not a ready replay')
  }

  const players = replay.match.players.map((player, index) => ({
    ...player,
    name: standInNames[index],
    brawlhallaId: index + 1,
  }))

  return { ...replay, art: await readArt(), match: { ...replay.match, players } }
}

function addressOf(still: Still): string {
  const query = new URLSearchParams({
    match: 'duel',
    step: String(still.step ?? 0),
    overlays: (still.overlays ?? []).join(','),
    ...still.demo,
  })

  if (still.state) {
    query.set('state', still.state)
  }

  return `http://127.0.0.1:${port}/?${query}`
}

async function showWholeStage(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'View' }).focus()
  await page.keyboard.press('c')
  // the view eases from one camera to the other
  await page.waitForTimeout(1000)
}

async function toWebp(page: Page, png: Buffer): Promise<{ bytes: Uint8Array; size: Size }> {
  const { bytes, size } = await page.evaluate(
    async ([source, quality]) => {
      const image = await createImageBitmap(await (await fetch(source)).blob())
      const canvas = new OffscreenCanvas(image.width, image.height)

      canvas.getContext('2d')?.drawImage(image, 0, 0)

      const blob = await canvas.convertToBlob({ type: 'image/webp', quality })
      const bytes = new Uint8Array(await blob.arrayBuffer())

      return { bytes: Array.from(bytes), size: { width: image.width, height: image.height } }
    },
    [`data:image/png;base64,${png.toString('base64')}`, webpQuality] as const,
  )

  return { bytes: Uint8Array.from(bytes), size }
}

async function takeStill(page: Page, name: string, still: Still): Promise<Size> {
  await page.goto(addressOf(still))

  if (still.state) {
    // the line a state shows, on the stage or in the bar, which a short wait holds back at first
    await page.locator('.btv-state-line, .btv-bar-note').first().waitFor()
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(lateLineMs)
  } else {
    await page.locator('body[data-art="ready"] canvas').first().waitFor()
    // the match is ready before the art of this step is, and says so until it is
    await page.waitForLoadState('networkidle')
    await page.locator('.btv-bar-note, .btv-note').first().waitFor({ state: 'detached' })
    await page.waitForTimeout(fadeInMs)
  }

  if (still.isWholeStage) {
    await showWholeStage(page)
  }

  const target = still.hasControls || still.state ? page.locator('#root > *') : page.locator('canvas').first()
  const box = await target.boundingBox()

  if (!box) {
    throw new Error(`take the still ${name}: the viewer isn't on the page`)
  }

  const crop = still.crop ?? { left: 0, top: 0, width: 1 }

  const clip = {
    x: box.x + box.width * crop.left,
    y: box.y + box.height * crop.top,
    width: box.width * crop.width,
    height: box.height * (crop.height ?? crop.width),
  }

  const { bytes, size } = await toWebp(page, await page.screenshot({ clip }))

  await Bun.write(`${stillsDirectory}${name}.webp`, bytes)
  console.log(`wrote ${name}.webp, ${Math.round(bytes.length / 1000)} kB`)

  return size
}

const isSize = (value: unknown): value is Size =>
  typeof value === 'object' && value !== null && 'width' in value && 'height' in value

const isSizes = (value: unknown): value is Record<string, Size> =>
  typeof value === 'object' && value !== null && Object.values(value).every(isSize)

function readSizes(written: unknown): Record<string, Size> {
  if (!isSizes(written)) {
    throw new Error('take the stills: stills.json has an entry without a width and height')
  }

  return written
}

// the docs read each still's size from here, so a page keeps its place while its pictures load
async function writeSizes(taken: Record<string, Size>): Promise<void> {
  const file = Bun.file(`${stillsDirectory}stills.json`)
  const known: Record<string, Size> = (await file.exists()) ? readSizes(await file.json()) : {}
  const merged = { ...known, ...taken }
  const listed = Object.keys(stills).flatMap((name) => (merged[name] ? [[name, merged[name]] as const] : []))

  await Bun.write(file, `${JSON.stringify(Object.fromEntries(listed), null, 2)}\n`)
}

const wanted = process.argv.slice(2)
const unknown = wanted.filter((name) => !(name in stills))

if (unknown.length > 0) {
  throw new Error(`take the stills: there is no still named ${unknown.join(', ')}`)
}

const queue = Object.entries(stills).filter(([name]) => wanted.length === 0 || wanted.includes(name))
const sizes: Record<string, Size> = {}
const replay = await readReplay()

const server = await createServer({
  root: demoDirectory,
  configFile: `${demoDirectory}vite.config.ts`,
  server: { host: '127.0.0.1', port, strictPort: true },
})

await mkdir(stillsDirectory, { recursive: true })
await server.listen()

const browser = await chromium.launch()

async function workThroughQueue(): Promise<void> {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [name, still] = next
    // a small stage at a high density keeps labels and lines readable once the still is scaled down
    const width = still.hasControls ? 960 : 672
    const page = await browser.newPage({ viewport: { width, height: 800 }, deviceScaleFactor: still.crop ? 3 : 2 })

    await page.route('**/replay/duel', (route) => route.fulfill({ json: replay }))
    sizes[name] = await takeStill(page, name, still)
    await page.close()
  }
}

try {
  await Promise.all(Array.from({ length: tabCount }, workThroughQueue))
  await writeSizes(sizes)
} finally {
  await browser.close()
  await server.close()
}
