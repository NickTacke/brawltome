import { expect, test } from 'bun:test'
import { PAGE_BYTES, readSavedMemory, restoreMemory, saveMemory } from '../src/saved-memory'

const filled = (value: number, length: number) => new Array<number>(length).fill(value)

function fileOf(runs: Array<[address: number, bytes: number[]]>): ArrayBuffer {
  const header = [2, runs.length, ...runs.flatMap(([address, bytes]) => [address, bytes.length])]

  return new Uint8Array([...new Uint8Array(new Uint32Array(header).buffer), ...runs.flatMap(([, bytes]) => bytes)])
    .buffer
}

test('a saved memory goes in its place, with nothing in between', () => {
  const memory = new WebAssembly.Memory({ initial: 2 })
  const all = new Uint8Array(memory.buffer)

  const file = fileOf([
    [8, [1, 2]],
    [PAGE_BYTES, [3]],
  ])

  all.fill(7)
  restoreMemory(memory, readSavedMemory(file))

  expect([...all.subarray(6, 12)]).toEqual([0, 0, 1, 2, 0, 0])
  expect([all[PAGE_BYTES], all[PAGE_BYTES + 1], all.at(-1)]).toEqual([3, 0, 0])
})

test('a memory that was saved comes back as it was, whatever it grew by', () => {
  const memory = new WebAssembly.Memory({ initial: 2 })
  const before = new Uint8Array(memory.buffer)

  before.set([1, 2, 3], 4094)
  before.set([4], 3 * 4096)
  before.set([5], 2 * PAGE_BYTES - 1)

  const wanted = before.slice()
  const saved = saveMemory(memory)

  expect(saved.runs).toEqual([
    [0, 8192],
    [12_288, 4096],
    [2 * PAGE_BYTES - 4096, 4096],
  ])

  memory.grow(1)

  const after = new Uint8Array(memory.buffer)

  after.fill(9)
  restoreMemory(memory, saved)

  expect(after.slice(0, 2 * PAGE_BYTES)).toEqual(wanted)
  expect(after.slice(2 * PAGE_BYTES)).toEqual(new Uint8Array(PAGE_BYTES))
})

test('a saved memory that is cut off says so', () => {
  const file = fileOf([[128, filled(1, 3)]])

  expect(() => readSavedMemory(new ArrayBuffer(4))).toThrow('the saved game is empty')
  expect(() => readSavedMemory(file.slice(0, 12))).toThrow('cut off: 12 of')
  expect(() => readSavedMemory(file.slice(0, -1))).toThrow(`cut off: ${file.byteLength - 1} of ${file.byteLength}`)
})
