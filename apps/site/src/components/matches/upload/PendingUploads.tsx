import type { MyReplayContract } from '@brawltome/contracts'
import { isUnfinished, replayStatusText } from '../matches-model'
import { replayName } from './replay-name'

type PendingUploadsProps = { uploads: MyReplayContract[]; message: string | null }

const line = 'flex h-11 items-center justify-between gap-4 border-b border-line/40 text-[0.9375rem]'

// replays being read, and those that lately couldn't be, above the sessions they will join. the first session draws
// the line under them
export function PendingUploads({ uploads, message }: PendingUploadsProps) {
  if (uploads.length === 0 && !message) {
    return null
  }

  return (
    <ul aria-live="polite" className="border-t border-line/40 [&>li:last-child]:border-b-0">
      {uploads.map((replay) => (
        <li key={replay.uploadId} className={line}>
          <span className="truncate font-semibold text-strong">{replayName(replay.fileName)}</span>
          <span className={`shrink-0 ${isUnfinished(replay) ? 'text-soft' : 'text-record-loss'}`}>
            {replayStatusText(replay)}
          </span>
        </li>
      ))}
      {message ? (
        <li role="alert" className={`${line} font-semibold text-record-loss`}>
          {message}
        </li>
      ) : null}
    </ul>
  )
}
