import { mock } from 'bun:test'
import type { Answer, Ask } from '../../src/game/messages'

// kept from before a test puts a page's own in its place, which EventTarget doesn't take
const NativeMessageEvent = MessageEvent

// a worker that writes down what it is asked and answers when a test says so
export class FakeWorker extends EventTarget implements Worker {
  onmessage = null
  onmessageerror = null
  onerror = null
  asked: Ask[] = []
  terminate = mock(() => {})

  postMessage(ask: Ask): void {
    this.asked.push(ask)
  }

  answer(data: Answer): void {
    this.dispatchEvent(new NativeMessageEvent('message', { data }))
  }

  kinds(): string[] {
    return this.asked.map(({ kind }) => kind)
  }

  // the turn of what it was asked last
  turn(): number {
    const last = this.asked.at(-1)

    return last && 'turn' in last ? last.turn : 0
  }
}
