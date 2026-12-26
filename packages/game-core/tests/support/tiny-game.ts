// a game of a few hundred bytes with the real one's functions, written out as WebAssembly. it keeps its step as text in
// its memory, and holding, damage and weapons each write one character of it, so a test can read back what it was told
import type { GameFiles } from '../../src/game-files'
import { PAGE_BYTES } from '../../src/saved-memory'
import { lookAt } from './look'

export const PAGES = 3
// the match is over after this many steps
export const STEPS = 6

const textAt = 1000
const overAt = 900

// the game refuses it
export const FAILING_DAMAGE = 9

// just past what it starts with, so a name only fits once the memory grew
const nameAt = PAGES * PAGE_BYTES
const growName = 'emscripten_resize_heap'
const zero = 48

const marks = { step: 'step 0', held1: 'one 0', held2: 'two 0', damage: 'hurt 0', weapon: 'with S', opened: 'opened 0' }
const type = Object.values(marks).join(', ')
const text = JSON.stringify(lookAt({ step: 0, events: [{ step: 0, type }] }))
const placeOf = (mark: keyof typeof marks) => textAt + text.indexOf(marks[mark]) + marks[mark].length - 1

function unsigned(value: number): number[] {
  const low = value % 128
  const rest = Math.floor(value / 128)

  return rest > 0 ? [low + 128, ...unsigned(rest)] : [low]
}

function signed(value: number): number[] {
  const low = value % 128
  const rest = Math.floor(value / 128)

  return rest > 0 || low >= 64 ? [low + 128, ...signed(rest)] : [low]
}

const constant = (value: number) => [0x41, ...signed(value)]
const local = (index: number) => [0x20, index]
const load8 = [0x2d, 0, 0]
const store8 = [0x3a, 0, 0]
const add = [0x6a]
const sized = (bytes: number[]) => [...unsigned(bytes.length), ...bytes]
const nameBytes = (name: string) => sized([...new TextEncoder().encode(name)])
const section = (id: number, items: number[][]) => [id, ...sized([...unsigned(items.length), ...items.flat()])]
const code = (body: number[]) => sized([0, ...body, 0x0b])

const countUp = (mark: keyof typeof marks) => [
  ...constant(placeOf(mark)),
  ...constant(placeOf(mark)),
  ...load8,
  ...constant(1),
  ...add,
  ...store8,
]

const step = [...countUp('step'), ...constant(placeOf('step')), ...load8, ...constant(zero + STEPS), 74]

const hold = [
  ...constant(placeOf('held1')),
  ...local(0),
  ...constant(1),
  107,
  ...constant(placeOf('held2') - placeOf('held1')),
  108,
  ...add,
  ...local(1),
  ...constant(zero),
  ...add,
  ...store8,
  ...constant(0),
]

const damage = [
  ...constant(placeOf('damage')),
  ...local(1),
  ...constant(zero),
  ...add,
  ...store8,
  ...local(1),
  ...constant(FAILING_DAMAGE),
  70,
]

const weapon = [...constant(placeOf('weapon')), ...local(1), ...load8, ...store8, ...constant(0)]

// the one function it asks for comes first
const grow = [0x10, 0]
const drop = 0x1a
const malloc = [...constant(nameAt + 64), ...grow, drop, ...constant(nameAt)]

const functions: Array<[name: string, type: number, body: number[]]> = [
  ['malloc', 1, malloc],
  ['room_open', 0, countUp('opened')],
  ['room_step', 1, step],
  ['room_hold', 2, hold],
  ['room_damage', 2, damage],
  ['room_weapon', 2, weapon],
  ['room_look', 3, constant(textAt)],
  ['room_text', 3, constant(overAt)],
]

const i32 = 0x7f

const wasm = new Uint8Array([
  // `\0asm`, version 1
  0,
  0x61,
  0x73,
  0x6d,
  1,
  0,
  0,
  0,
  ...section(1, [
    [0x60, 0, 0],
    [0x60, 1, i32, 1, i32],
    [0x60, 2, i32, i32, 1, i32],
    [0x60, 0, 1, i32],
  ]),
  ...section(2, [[...nameBytes('env'), ...nameBytes(growName), 0, 1]]),
  ...section(
    3,
    functions.map(([, type]) => [type]),
  ),
  ...section(5, [[0, 1]]),
  ...section(7, [
    [...nameBytes('memory'), 2, 0],
    ...functions.map(([name], index) => [...nameBytes(name), 0, index + 1]),
  ]),
  ...section(
    10,
    functions.map(([, , body]) => code(body)),
  ),
])

function saveOf(runs: Array<[address: number, bytes: number[]]>): ArrayBuffer {
  const header = [PAGES, runs.length, ...runs.flatMap(([address, bytes]) => [address, bytes.length])]

  return new Uint8Array([...new Uint8Array(new Uint32Array(header).buffer), ...runs.flatMap(([, bytes]) => bytes)])
    .buffer
}

const encoded = (value: string) => [...new TextEncoder().encode(`${value}\0`)]

export const ABOUT = {
  format: 3,
  patch: '11.00',
  steps: STEPS,
  players: [
    { slot: 1, name: 'Bödvar', weapon: 'Sword', weapons: { Sword: 'a__Sword', Hammer: 'a__Hammer' } },
    { slot: 2, name: 'Cassidy', weapon: 'Unarmed', weapons: { Unarmed: 'a__Kick' } },
  ],
}

type TinyOptions = {
  about?: unknown
  // what it says when it takes no more steps, or when a weapon or damage fails
  stopsWith?: string
}

export function tinyFiles({ about = ABOUT, stopsWith = 'no steps for 300 frames' }: TinyOptions = {}): GameFiles {
  const files: Record<string, ArrayBuffer> = {
    'game.json': new Uint8Array(new TextEncoder().encode(JSON.stringify(about))).buffer,
    'game.wasm': wasm.buffer,
    'save.bin': saveOf([
      [overAt, encoded(stopsWith)],
      [textAt, encoded(text)],
    ]),
  }

  return { name: 'tiny', read: async (file) => files[file] }
}
