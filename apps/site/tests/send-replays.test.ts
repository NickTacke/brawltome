import { describe, expect, test } from 'bun:test'
import { refusalLinesOf } from '../src/components/matches/upload/refusal-lines'
import type { Rejection } from '../src/components/matches/upload/send-replays'
import { sendReplays } from '../src/components/matches/upload/send-replays'
import type { UploadAnswer } from '../src/server/replay-data'

const filesOf = (count: number) => Array.from({ length: count }, (_, index) => new File(['x'], `${index + 1}.replay`))

function answerOf(files: File[], rejectionOf: (file: File, index: number) => Rejection | null): UploadAnswer {
  const outcomes = files.map((file, index) => {
    const rejection = rejectionOf(file, index)
    const status = rejection ? ('rejected' as const) : ('queued' as const)

    return { uploadId: null, fileName: file.name, status, matchId: null, rejection }
  })

  return { kind: 'uploaded', outcomes }
}

// an api that holds 20 unread replays of one player, and reads all but a few of them whenever it is waited for
function queueingApi(readPerWait: number) {
  const taken: string[] = []
  let unread = 0
  let waits = 0

  return {
    taken,
    waitCount: () => waits,
    send: async (files: File[]) =>
      answerOf(files, (file) => {
        if (unread >= 20) {
          return 'too-many-pending'
        }

        unread += 1
        taken.push(file.name)

        return null
      }),
    waitForRoom: async () => {
      waits += 1
      unread = Math.max(0, unread - readPerWait)
    },
    onSent: () => undefined,
  }
}

describe('sending replays', () => {
  test('a big drop waits for room and arrives whole, in order', async () => {
    const files = filesOf(70)
    const api = queueingApi(15)

    expect(await sendReplays(files, api)).toEqual({ refusals: [], known: [], unsentCount: 0, stoppedBy: null })
    expect(api.taken).toEqual(files.map((file) => file.name))
  })

  test('it gives up when no room comes, and says what was left', async () => {
    const api = queueingApi(0)
    const { refusals } = await sendReplays(filesOf(50), api)

    expect(api.taken).toHaveLength(20)
    expect(api.waitCount()).toBe(36)
    expect(refusals).toHaveLength(30)
    expect(refusalLinesOf(refusals)).toEqual([{ files: '30 replays', reason: 'Too many waiting' }])
  })

  test('those turned away don’t count as sent until they are taken', async () => {
    const counts: number[] = []

    await sendReplays(filesOf(50), { ...queueingApi(15), onSent: (count) => counts.push(count) })

    expect(counts).toEqual([20, 35, 50])
  })

  test('refused files are kept with their reason and not sent again', async () => {
    const sent: number[] = []

    const send = async (files: File[]) => {
      sent.push(files.length)

      return answerOf(files, (_, index) => (index === 0 ? 'too-large' : 'daily-limit'))
    }

    const { refusals } = await sendReplays(filesOf(3), { ...queueingApi(0), send })

    expect(sent).toEqual([3])

    expect(refusalLinesOf(refusals)).toEqual([
      { files: '1', reason: 'Too large' },
      { files: '2 replays', reason: 'Daily limit reached' },
    ])
  })

  test('a file that was a match already is told with its match', async () => {
    const send = async (files: File[]): Promise<UploadAnswer> => ({
      kind: 'uploaded',
      outcomes: files.map((file, index) => ({
        uploadId: null,
        fileName: file.name,
        status: index === 0 ? ('done' as const) : ('queued' as const),
        matchId: index === 0 ? 'known-match' : null,
        rejection: null,
      })),
    })

    const { known } = await sendReplays(filesOf(2), { ...queueingApi(0), send })

    expect(known).toEqual([{ matchId: 'known-match', fileName: '1.replay' }])
  })

  test('a failed send stops the rest, and says how many that were', async () => {
    let sends = 0

    const send = async (files: File[]): Promise<UploadAnswer> => {
      sends += 1

      return sends === 1 ? answerOf(files, () => null) : { kind: 'failed' }
    }

    expect(await sendReplays(filesOf(60), { ...queueingApi(0), send })).toEqual({
      refusals: [],
      known: [],
      unsentCount: 40,
      stoppedBy: 'failed',
    })
  })
})
