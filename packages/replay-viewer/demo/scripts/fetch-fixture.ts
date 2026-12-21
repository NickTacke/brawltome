// writes demo/public/doubles.timeline.json.gz: a real public ranked 2v2 on brawltome.app, four players in
// non-default skins on Shadowscar Landing, in the replay api's timeline shape. the site serves the trimmed timeline
// its match page plays, so the events, inputs, moves and looks come out empty
import { gzipSync } from 'node:zlib'

// the build is the parser version the match was read with, and it is part of the address the site serves it at
const match = { id: 'a4a6a94b-036f-4375-92ec-dfde0645b839', build: 'main-ec5fa57', patch: '11.02' }

type Track = { from: number; x: number[]; y: number[] }

type Playback = {
  stepMs: number
  startStep: number
  endStep: number
  stepZeroTime: number | null
  animations: Array<[string, string]>
  objectAnimations: Array<[string, string]>
  objects: Array<Record<string, unknown>>
  positions: { every: number } & Record<string, Track | number>
  state: Record<string, Record<string, unknown>>
}

const source = `https://brawltome.app/match/${match.id}/playback/${match.build}/1`
const target = new URL('../public/doubles.timeline.json.gz', import.meta.url)
const answer = await fetch(source)

if (!answer.ok) {
  throw new Error(`read ${source}: HTTP ${answer.status}`)
}

const parsed: unknown = await answer.json()

// only the outer shape is checked; the site serves it from a schema of its own
function isPlayback(value: unknown): value is Playback {
  return typeof value === 'object' && value !== null && 'state' in value && 'positions' in value
}

if (!isPlayback(parsed)) {
  throw new Error(`read ${source}: not a playback timeline`)
}

const playback = parsed
const nameOf = ([animationClass, name]: [string, string]) => ({ class: animationClass, name })

const state = Object.entries(playback.state).map(([slot, series]) => ({ slot: Number(slot), ...series }))

const slots = Object.entries(playback.positions)
  .filter((entry): entry is [string, Track] => typeof entry[1] !== 'number')
  .map(([slot, track]) => ({ slot: Number(slot), ...track }))

const timeline = {
  version: 1,
  build: match.build,
  patch: match.patch,
  stepMs: playback.stepMs,
  startStep: playback.startStep,
  endStep: playback.endStep,
  stepZeroTime: playback.stepZeroTime,
  events: [],
  positions: { every: playback.positions.every, slots },
  state,
  animations: playback.animations.map(nameOf),
  playerLooks: [],
  objects: playback.objects,
  objectAnimations: playback.objectAnimations.map(nameOf),
  objectLooks: [],
  stage: null,
  motion: null,
  hitboxes: null,
}

await Bun.write(target, gzipSync(JSON.stringify(timeline)))
console.log(`wrote ${target.pathname}`)
