import { useState } from 'react'
import { uploadReplays } from '../../../server/replays'
import { writeReplayForm } from './replay-form'
import type { Refusal, SendResult } from './send-replays'
import { sendReplays } from './send-replays'

export type ReplayUpload = {
  isUploading: boolean
  // why nothing more was sent
  message: string | null
  // the files of the last drop the api didn't take
  refusals: Refusal[]
  upload: (files: File[]) => Promise<void>
}

const waitForRoomMs = 5000

function stopTextOf({ stoppedBy, unsentCount }: SendResult): string | null {
  if (stoppedBy === null) {
    return null
  }

  if (stoppedBy === 'notVerified') {
    return 'Link your account with Steam first.'
  }

  return unsentCount === 1 ? 'The upload didn’t go through.' : `${unsentCount} replays didn’t go through.`
}

function send(files: File[]) {
  return uploadReplays({ data: writeReplayForm(files) }).catch(() => ({ kind: 'failed' }) as const)
}

function waitForRoom(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, waitForRoomMs)
  })
}

// sends the files, and refreshes the page to show them
export function useReplayUpload(refresh: () => Promise<void>): ReplayUpload {
  const [isUploading, setIsUploading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [refusals, setRefusals] = useState<Refusal[]>([])

  async function upload(files: File[]) {
    const replays = files.filter((file) => file.name.endsWith('.replay'))

    setRefusals([])

    if (replays.length === 0) {
      setMessage('Only .replay files can be uploaded.')

      return
    }

    setIsUploading(true)
    setMessage(null)

    const result = await sendReplays(replays, { send, waitForRoom, onTaken: () => void refresh() })

    setRefusals(result.refusals)
    setMessage(stopTextOf(result))
    setIsUploading(false)
    await refresh()
  }

  return { isUploading, message, refusals, upload }
}
