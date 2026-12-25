import type { ReplayUploadResultContract } from '@brawltome/contracts'
import { MAX_REPLAYS_PER_UPLOAD } from '@brawltome/contracts/limits'
import type { UploadAnswer } from '../../../server/replay-data'
import type { ReadyMatch } from '../matches-model'

export type Rejection = NonNullable<ReplayUploadResultContract['outcomes'][number]['rejection']>

export type Refusal = { fileName: string; rejection: Rejection }

export type SendResult = {
  refusals: Refusal[]
  // the files that were a match already
  known: ReadyMatch[]
  unsentCount: number
  // why the rest wasn't sent; null when all of it was
  stoppedBy: Exclude<UploadAnswer['kind'], 'uploaded'> | null
}

type Sending = {
  send: (files: File[]) => Promise<UploadAnswer>
  // resolves when it is worth trying again
  waitForRoom: () => Promise<void>
  // how many of the files are dealt with, taken or refused
  onSent: (count: number) => void
}

// with a wait of five seconds, three minutes in which not one waiting replay was read
const mostWaitsInARow = 36

// sends in batches the api takes. it only holds so many unread replays of one player, so what it had no room for goes
// again once it has read some
export async function sendReplays(files: File[], { send, waitForRoom, onSent }: Sending): Promise<SendResult> {
  const refusals: Refusal[] = []
  const known: ReadyMatch[] = []
  let unsent = files
  let waits = 0

  while (unsent.length > 0) {
    const batch = unsent.slice(0, MAX_REPLAYS_PER_UPLOAD)
    const answer = await send(batch)

    if (answer.kind !== 'uploaded') {
      return { refusals, known, unsentCount: unsent.length, stoppedBy: answer.kind }
    }

    const { turnedAway, refused, matched } = sortOut(batch, answer.outcomes)

    refusals.push(...refused)
    known.push(...matched)
    unsent = [...turnedAway, ...unsent.slice(batch.length)]

    if (turnedAway.length < batch.length) {
      waits = 0
      onSent(files.length - unsent.length)
    }

    if (turnedAway.length === 0) {
      continue
    }

    if (waits === mostWaitsInARow) {
      const leftOver = unsent.map(({ name }) => ({ fileName: name, rejection: 'too-many-pending' as const }))

      return { refusals: [...refusals, ...leftOver], known, unsentCount: 0, stoppedBy: null }
    }

    waits += 1
    await waitForRoom()
  }

  return { refusals, known, unsentCount: 0, stoppedBy: null }
}

// the outcomes come in the order of the files
function sortOut(batch: File[], outcomes: ReplayUploadResultContract['outcomes']) {
  const turnedAway = batch.filter((_, index) => outcomes[index]?.rejection === 'too-many-pending')

  const refused = outcomes.flatMap(({ fileName, rejection }) =>
    rejection && rejection !== 'too-many-pending' ? [{ fileName, rejection }] : [],
  )

  const matched = outcomes.flatMap(({ fileName, matchId }) => (matchId ? [{ matchId, fileName }] : []))

  return { turnedAway, refused, matched }
}
