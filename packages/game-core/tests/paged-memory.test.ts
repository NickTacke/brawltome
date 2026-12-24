import { describe, expect, test } from 'bun:test'
import { PAGE_BYTES } from '../src/block-map'
import { PIECE_BYTES } from '../src/game-files'
import { readPack } from '../src/pack'
import { createPagedMemory } from '../src/paged-memory'

type Run = { address: number; bytes: number[] }

const pages = 4200
const runAt = 270_417_408
const block = (value: number, length = 64) => new Array<number>(length).fill(value)

function packFile(runs: Run[], emptyRuns: Array<[number, number]> = []): ArrayBuffer {
  const numbers = [
    pages,
    runs.length,
    emptyRuns.length,
    ...runs.flatMap(({ address, bytes }) => [address, bytes.length]),
    ...emptyRuns.flat(),
  ]

  const header = new Uint8Array(new Uint32Array(numbers).buffer)

  return new Uint8Array([...header, ...runs.flatMap(({ bytes }) => bytes)]).buffer
}

test('a pack is read as it was written', () => {
  const pack = readPack(packFile([{ address: 128, bytes: [1, 2, 3] }], [[512, 64]]))

  expect(pack).toMatchObject({ pages, runs: [[128, 3]], emptyRuns: [[512, 64]] })
  expect([...pack.bytes]).toEqual([1, 2, 3])
  expect(() => readPack(new ArrayBuffer(4))).toThrow('the saved game is empty')
})

test('a pack that is cut off says so', () => {
  const file = packFile([{ address: 128, bytes: [1, 2, 3] }], [[512, 64]])

  expect(() => readPack(file.slice(0, -1))).toThrow(`cut off: ${file.byteLength - 1} of ${file.byteLength} bytes`)
  expect(() => readPack(file.slice(0, 16))).toThrow('cut off: 16 of')
})

describe('paged memory', () => {
  // the whole save holds 9 everywhere but where the packs say
  function open(runs: Run[], pieceLength = PIECE_BYTES) {
    const memory = new WebAssembly.Memory({ initial: pages })
    const asked: number[] = []

    const paged = createPagedMemory(memory, readPack(packFile(runs)), (piece) => {
      asked.push(piece)

      return new Uint8Array(pieceLength).fill(9)
    })

    paged.fill(true)

    return { memory, paged, asked, at: (address: number) => paged.bytes()[address] }
  }

  const pieceAt = Math.ceil(runAt / PIECE_BYTES) * PIECE_BYTES

  test('fetches the piece around a miss and leaves the blocks that are there', () => {
    const { paged, asked, at } = open([{ address: pieceAt, bytes: block(1) }])

    paged.bytes()[pieceAt] = 5
    paged.miss(pieceAt + 100, 4)

    expect(asked).toEqual([pieceAt / PIECE_BYTES])
    expect(at(pieceAt)).toBe(5)
    expect(at(pieceAt + 64)).toBe(9)
  })

  test('fetches every piece of a read across two', () => {
    const { paged, asked } = open([])

    paged.miss(pieceAt + PIECE_BYTES - 2, 4)
    expect(asked).toEqual([pieceAt / PIECE_BYTES, pieceAt / PIECE_BYTES + 1])
  })

  test('takes no piece that is cut off', () => {
    const { paged } = open([], 5)

    expect(() => paged.miss(pieceAt, 4)).toThrow(`is 5 of ${PIECE_BYTES} bytes`)
  })

  test('takes the second pack in without touching what play has changed', () => {
    const { paged, at } = open([{ address: pieceAt, bytes: block(1) }])

    paged.miss(pieceAt + 64, 4)
    paged.bytes()[pieceAt + 64] = 6

    paged.add(
      readPack(
        packFile([
          { address: pieceAt + 64, bytes: block(2) },
          { address: pieceAt + PIECE_BYTES, bytes: block(3) },
        ]),
      ),
    )

    paged.addSome(1000)

    expect(at(pieceAt + 64)).toBe(6)
    expect(at(pieceAt + PIECE_BYTES)).toBe(3)
  })

  test('starts over from the save, with everything that came in since', () => {
    const { paged, asked, at } = open([{ address: pieceAt, bytes: block(1) }])

    paged.miss(pieceAt + 64, 4)
    paged.bytes().fill(7, pieceAt, pieceAt + 128)
    paged.fill(false)

    expect([at(pieceAt), at(pieceAt + 64)]).toEqual([1, 9])
    expect(asked).toHaveLength(1)
  })

  test('starts over with nothing in the memory the game grew by', () => {
    const { memory, paged, at } = open([])
    const end = pages * PAGE_BYTES

    memory.grow(1)
    paged.bytes()[end + 5] = 7
    paged.fill(false)

    expect(at(end + 5)).toBe(0)
  })

  test('never asks for more than the save has', () => {
    const { paged, asked } = open([])
    const end = pages * PAGE_BYTES

    paged.miss(end - 64, 64)

    expect(asked).toEqual([end / PIECE_BYTES - 1])
  })
})
