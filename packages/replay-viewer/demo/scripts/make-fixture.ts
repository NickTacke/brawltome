// writes demo/public/duel.timeline.json.gz: the site's duel fixture (apps/site/tests/fixtures/duel-a.playback.json.gz,
// a real ranked 1v1 on Demon Island with the players' names removed) in the replay api's timeline shape. the site's
// copy is trimmed to what the match page plays, so it has no inputs, moves, looks or events; those come out empty
import { gunzipSync, gzipSync } from 'node:zlib'

type Series = Array<[number, unknown]>

type Line = {
  stepMs: number
  startStep: number
  endStep: number
  stepZeroTime: number | null
  animations: Array<[string, string]>
  objectAnimations: Array<[string, string]>
  objects: Array<Record<string, unknown>>
  positions: { every: number } & Record<string, { from: number; x: number[]; y: number[] } | number>
  state: Record<string, Record<string, Series>>
}

const seriesNames = [
  'status',
  'damage',
  'stocks',
  'weapon',
  'move',
  'facingRight',
  'inAir',
  'onWall',
  'hitstun',
  'dodging',
  'gravityCancel',
  'airJumpsUsed',
  'invulnerable',
  'afterRespawn',
  'lastHit',
  'input',
  'animation',
  'look',
]

const source = new URL('../../../../apps/site/tests/fixtures/duel-a.playback.json.gz', import.meta.url)
const target = new URL('../public/duel.timeline.json.gz', import.meta.url)
const parsed: unknown = JSON.parse(gunzipSync(await Bun.file(source).arrayBuffer()).toString())

// only the outer shape is checked; the fixture is the site's own
function isLine(value: unknown): value is Line {
  return typeof value === 'object' && value !== null && 'state' in value && 'positions' in value
}

if (!isLine(parsed)) {
  throw new Error(`read ${source.pathname}: not a replay line timeline`)
}

const line = parsed
const nameOf = ([animationClass, name]: [string, string]) => ({ class: animationClass, name })

const state = Object.entries(line.state).map(([slot, series]) => ({
  slot: Number(slot),
  ...Object.fromEntries(seriesNames.map((name) => [name, series[name] ?? []])),
}))

const slots = Object.entries(line.positions)
  .filter((entry): entry is [string, { from: number; x: number[]; y: number[] }] => typeof entry[1] !== 'number')
  .map(([slot, track]) => ({ slot: Number(slot), ...track }))

const objects = line.objects.map((object) => ({
  follows: null,
  look: null,
  behind: false,
  alpha: [],
  ...object,
}))

const timeline = {
  version: 1,
  build: 'fixture',
  patch: '11.00',
  stepMs: line.stepMs,
  startStep: line.startStep,
  endStep: line.endStep,
  stepZeroTime: line.stepZeroTime,
  events: [],
  positions: { every: line.positions.every, slots },
  state,
  animations: line.animations.map(nameOf),
  playerLooks: [],
  objects,
  objectAnimations: line.objectAnimations.map(nameOf),
  objectLooks: [],
  stage: null,
  motion: null,
  hitboxes: null,
}

await Bun.write(target, gzipSync(JSON.stringify(timeline)))
console.log(`wrote ${target.pathname}`)
