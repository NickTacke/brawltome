import type { MyReplayContract } from '@brawltome/contracts'
import type { ReadyMatch } from '../matches-model'
import { isUnfinished, replayStatusText } from '../matches-model'
import { ReadyLines } from './ReadyLines'
import { refusalLinesOf } from './refusal-lines'
import { replayName } from './replay-name'
import { uploadLine } from './upload-line'
import type { ReplayUpload } from './use-replay-upload'

type PendingUploadsProps = { uploads: MyReplayContract[]; ready: ReadyMatch[] } & Pick<
  ReplayUpload,
  'message' | 'refusals'
>

function UploadLine({ name, status, isFine }: { name: string; status: string; isFine: boolean }) {
  return (
    <li className={uploadLine}>
      <span className="truncate font-semibold text-strong">{name}</span>
      <span className={`shrink-0 ${isFine ? 'text-soft' : 'text-record-loss'}`}>{status}</span>
    </li>
  )
}

// replays being read, those that lately couldn't be, and those of the last drop that weren't taken, above the sessions
// they will join, with the way to those that ended up further down. the first session draws the line under them
export function PendingUploads({ uploads, ready, message, refusals }: PendingUploadsProps) {
  if (uploads.length === 0 && ready.length === 0 && refusals.length === 0 && !message) {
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
        <li role="alert" className={`${uploadLine} font-semibold text-record-loss`}>
          {message}
        </li>
      ) : null}
      <ReadyLines ready={ready} />
    </ul>
  )
}
