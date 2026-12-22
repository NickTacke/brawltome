import type { MyReplayContract } from '@brawltome/contracts'
import { isUnfinished, replayStatusText } from '../matches-model'
import { refusalLinesOf } from './refusal-lines'
import { replayName } from './replay-name'
import type { ReplayUpload } from './use-replay-upload'

type PendingUploadsProps = { uploads: MyReplayContract[] } & Pick<ReplayUpload, 'message' | 'refusals'>

const line = 'flex h-11 items-center justify-between gap-4 border-b border-line/40 text-[0.9375rem]'

function UploadLine({ name, status, isFine }: { name: string; status: string; isFine: boolean }) {
  return (
    <li className={line}>
      <span className="truncate font-semibold text-strong">{name}</span>
      <span className={`shrink-0 ${isFine ? 'text-soft' : 'text-record-loss'}`}>{status}</span>
    </li>
  )
}

// replays being read, those that lately couldn't be, and those of the last drop that weren't taken, above the sessions
// they will join. the first session draws the line under them
export function PendingUploads({ uploads, message, refusals }: PendingUploadsProps) {
  if (uploads.length === 0 && refusals.length === 0 && !message) {
    return null
  }

  return (
    <ul aria-live="polite" className="border-t border-line/40 [&>li:last-child]:border-b-0">
      {uploads.map((replay) => (
        <UploadLine
          key={replay.uploadId}
          name={replayName(replay.fileName)}
          status={replayStatusText(replay)}
          isFine={isUnfinished(replay)}
        />
      ))}
      {refusalLinesOf(refusals).map(({ files, reason }) => (
        <UploadLine key={reason} name={files} status={reason} isFine={false} />
      ))}
      {message ? (
        <li role="alert" className={`${line} font-semibold text-record-loss`}>
          {message}
        </li>
      ) : null}
    </ul>
  )
}
