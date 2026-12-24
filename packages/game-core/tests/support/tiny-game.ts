// a game of a few hundred bytes with the real one's functions, written out as WebAssembly. it keeps its step as text in
// its memory, and holding, damage and weapons each write one character of it, so a test can read back what it was told
import { mock } from 'bun:test'
import type { GameFiles } from '../../src/game-files'
import { lookAt } from './look'

export const PAGES = 4200
// a block of the save that is in no pack, so the first step has to ask for it
export const MISSING_AT = 270_417_408 + 64
// the match is over after this many steps
export const STEPS = 6

const mapAt = 4_194_304
const textAt = 1000
const overAt = 900
const nameAt = 8192
const zero = 48

const marks = { step: 'step 0', held1: 'one 0', held2: 'two 0', damage: 'hurt 0', weapon: 'with S', piece: 'read 0' }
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

const step = [
  ...constant(mapAt + MISSING_AT / 64),
  ...load8,
  4,
  64,
  ...constant(MISSING_AT),
  ...constant(4),
  16,
  0,
  11,
  ...constant(placeOf('piece')),
  ...constant(MISSING_AT),
  ...load8,
  ...store8,
  ...constant(placeOf('step')),
  ...constant(placeOf('step')),
  ...load8,
  ...constant(1),
  ...add,
  ...store8,
  ...constant(placeOf('step')),
  ...load8,
  ...constant(zero + STEPS),
  74,
]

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

const damage = [...constant(placeOf('damage')), ...local(1), ...constant(zero), ...add, ...store8, ...constant(0)]
const weapon = [...constant(placeOf('weapon')), ...local(1), ...load8, ...store8, ...constant(0)]

const functions: Array<[name: string, type: number, body: number[]]> = [
  ['malloc', 1, constant(nameAt)],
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
    [0x60, 2, i32, i32, 0],
    [0x60, 1, i32, 1, i32],
    [0x60, 2, i32, i32, 1, i32],
    [0x60, 0, 1, i32],
  ]),
  ...section(2, [[...nameBytes('env'), ...nameBytes('miss'), 0, 0]]),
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

function packOf(runs: Array<[address: number, bytes: number[]]>): ArrayBuffer {
  const header = [PAGES, runs.length, 0, ...runs.flatMap(([address, bytes]) => [address, bytes.length])]

  return new Uint8Array([...new Uint8Array(new Uint32Array(header).buffer), ...runs.flatMap(([, bytes]) => bytes)])
    .buffer
}

const encoded = (value: string) => [...new TextEncoder().encode(`${value}\0`)]

export const ABOUT = {
  format: 1,
  patch: '11.00',
  steps: STEPS,
  players: [
    { slot: 1, name: 'Bödvar', weapon: 'Sword', weapons: { Sword: 'a__Sword', Hammer: 'a__Hammer' } },
    { slot: 2, name: 'Cassidy', weapon: 'Unarmed', weapons: { Unarmed: 'a__Kick' } },
  ],
}

type TinyOptions = {
  about?: unknown
  // whether the second pack has the missing block
  hasRest?: boolean
  // when the second pack comes in
  restComes?: Promise<void>
  readPiece?: GameFiles['readPiece']
  // what it says when it takes no more steps
  stopsWith?: string
}

const sameEverywhere = (_address: number, length: number) => new Uint8Array(length).fill(zero + 9)

export function tinyFiles(options: TinyOptions = {}) {
  const { about = ABOUT, hasRest = false, restComes = Promise.resolve(), readPiece = sameEverywhere } = options
  const { stopsWith = 'no steps for 300 frames' } = options
  const asked: Array<[address: number, length: number]> = []

  const files: Record<string, ArrayBuffer> = {
    'game.json': new Uint8Array(new TextEncoder().encode(JSON.stringify(about))).buffer,
    'game.wasm': wasm.buffer,
    'save.bin': packOf([
      [overAt, encoded(stopsWith)],
      [textAt, encoded(text)],
    ]),
    'more.bin': packOf(hasRest ? [[MISSING_AT, new Array<number>(64).fill(zero + 7)]] : []),
  }

  const source = {
    name: 'tiny',
    read: async (file) => {
      await (file === 'more.bin' ? restComes : undefined)

      return files[file]
    },
    readPiece: (address, length) => {
      asked.push([address, length])

      return readPiece(address, length)
    },
    close: mock(),
  } satisfies GameFiles

  return { files: source, asked }
}
