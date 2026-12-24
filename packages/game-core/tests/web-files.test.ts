import { afterEach, beforeEach, expect, test } from 'bun:test'
import { webFiles } from '../src'

let answer: { status: number; response: ArrayBuffer }
let asked: FakeRequest[]

// what a worker has and bun doesn't
class FakeRequest {
  sent: string[] = []
  timeout = 0
  status = 0
  response: unknown

  constructor() {
    asked.push(this)
  }

  open(method: string, url: string, isAsync: boolean): void {
    this.sent.push(`${method} ${url} ${isAsync ? 'later' : 'at once'}`)
  }

  setRequestHeader(name: string, value: string): void {
    this.sent.push(`${name}: ${value}`)
  }

  send(): void {
    Object.assign(this, answer)
  }
}

beforeEach(() => {
  asked = []
  Object.assign(globalThis, { XMLHttpRequest: FakeRequest })
})

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'XMLHttpRequest')
})

test('a piece comes in at once, and is not waited for without end', () => {
  answer = { status: 206, response: new Uint8Array([1, 2, 3]).buffer }

  expect(webFiles('http://game.test/11.00').readPiece(8, 3)).toEqual(new Uint8Array([1, 2, 3]))
  expect(asked[0].sent).toEqual(['GET http://game.test/11.00/whole.bin at once', 'Range: bytes=8-10'])
  expect(asked[0].timeout).toBeGreaterThan(0)
})

test('a piece that is cut off, or the whole file, fails', () => {
  const read = () => webFiles('http://game.test/').readPiece(8, 3)

  answer = { status: 206, response: new ArrayBuffer(2) }
  expect(read).toThrow('load 3 bytes of http://game.test/whole.bin at 8')

  answer = { status: 200, response: new ArrayBuffer(3) }
  expect(read).toThrow('load 3 bytes of')
})

test('outside a worker it says what to use', () => {
  Reflect.deleteProperty(globalThis, 'XMLHttpRequest')

  expect(() => webFiles('http://game.test/')).toThrow('use folderFiles or urlFiles')
})
