import { afterEach, describe, expect, test } from 'bun:test'
import { fetchViewerTimeline } from '../src/components/match/viewer/use-viewer-timeline'

type Reply = Response | Error

const timeline = { stepMs: 16, state: [] }
const fetchBefore = globalThis.fetch
const noWaits = [0, 0]

// read as unknown, as the stand-in timeline carries only what the download checks
async function loadedTimeline(): Promise<unknown> {
  return fetchViewerTimeline('/t', new AbortController().signal, noWaits)
}

let asked = 0

function answerWith(replies: Reply[]): void {
  asked = 0

  globalThis.fetch = (async () => {
    const reply = replies[asked] ?? replies.at(-1)

    asked += 1

    if (reply instanceof Error) {
      throw reply
    }

    return reply
  }) as unknown as typeof fetch
}

const busy = () => new Response('busy', { status: 503 })
const found = () => Response.json(timeline)

afterEach(() => {
  globalThis.fetch = fetchBefore
})

describe('the viewer timeline download', () => {
  test('tries again after a dropped connection, a busy server or a rate limit', async () => {
    answerWith([new TypeError('network'), busy(), found()])

    expect(await loadedTimeline()).toEqual(timeline)
    expect(asked).toBe(3)

    answerWith([new Response('slow down', { status: 429 }), found()])

    expect(await loadedTimeline()).toEqual(timeline)
    expect(asked).toBe(2)
  })

  test('tries again when the connection drops during the body', async () => {
    const cutOff = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"stepMs":16,'))
        controller.error(new TypeError('network error'))
      },
    })

    answerWith([new Response(cutOff), found()])

    expect(await loadedTimeline()).toEqual(timeline)
    expect(asked).toBe(2)
  })

  test('gives up once the waits run out', async () => {
    answerWith([busy(), busy(), busy(), found()])

    await expect(fetchViewerTimeline('/t', new AbortController().signal, noWaits)).rejects.toThrow('HTTP 503')
    expect(asked).toBe(3)
  })

  test("fails at once on an answer that asking again won't change", async () => {
    answerWith([new Response('gone', { status: 404 }), found()])

    await expect(fetchViewerTimeline('/t', new AbortController().signal, noWaits)).rejects.toThrow('HTTP 404')
    expect(asked).toBe(1)

    answerWith([Response.json({ nope: true }), found()])

    await expect(fetchViewerTimeline('/t', new AbortController().signal, noWaits)).rejects.toThrow('not a timeline')
    expect(asked).toBe(1)
  })

  test('stops trying once the page lets go of it', async () => {
    const controller = new AbortController()

    answerWith([busy(), found()])

    const download = fetchViewerTimeline('/t', controller.signal, [60_000])

    controller.abort()

    await expect(download).rejects.toThrow('HTTP 503')
    expect(asked).toBe(1)
  })
})
