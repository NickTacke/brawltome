import { MAX_REPLAYS_PER_UPLOAD } from '@brawltome/contracts/limits'
import { UploadMinimalistic } from '@solar-icons/react'
import type { ReactNode } from 'react'
import type { MatchesPage } from '../matches-model'
import { FileInput } from '../upload/FileInput'
import type { ReplayUpload } from '../upload/use-replay-upload'

const action =
  'flex h-11 shrink-0 items-center rounded-control px-4 whitespace-nowrap max-sm:h-9 max-sm:px-3 max-sm:text-sm'

// a step on the way to uploading isn't the page's main action yet, so it is as quiet as the leaderboard's corner link
const quiet = `${action} border border-line font-semibold text-strong transition-colors hover:border-soft/40 hover:bg-white/[0.04]`

// the match page's download button, with words
const loud = `${action} cursor-pointer gap-2 bg-raised font-semibold text-strong transition-[background-color] duration-150 hover:bg-white/[0.16] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary`

// words the narrowest phones have no room for beside the menu button
function NotOnNarrow({ children }: { children: ReactNode }) {
  return <span className="max-[374px]:hidden">{children}</span>
}

type HeadActionProps = { page: Exclude<MatchesPage, { kind: 'comingSoon' }> }

// the next step for a visitor who can't upload yet
export function HeadAction({ page }: HeadActionProps) {
  if (page.kind === 'signedOut') {
    return (
      <a href={page.signInUrl} className={quiet}>
        <span>
          Sign in<NotOnNarrow> to upload</NotOnNarrow>
        </span>
      </a>
    )
  }

  return (
    <a href="/account" className={quiet}>
      <span>
        Link Steam<NotOnNarrow> to upload</NotOnNarrow>
      </span>
    </a>
  )
}

// the count goes up by what the api takes at once, so an upload that fits in one go does without. the count alone fits
// beside a phone's menu button
function UploadProgress({ sentCount, totalCount }: Pick<ReplayUpload, 'sentCount' | 'totalCount'>) {
  if (totalCount <= MAX_REPLAYS_PER_UPLOAD) {
    return 'Uploading…'
  }

  return (
    <span className="tabular-nums">
      <span className="max-[419px]:sr-only">Uploading </span>
      {`${sentCount} of ${totalCount}`}
    </span>
  )
}

export function UploadAction({ upload }: { upload: ReplayUpload }) {
  return (
    <label className={`${loud} ${upload.isUploading ? 'cursor-default opacity-70' : ''}`}>
      <UploadMinimalistic className="size-5 max-sm:size-4.5" aria-hidden />
      {upload.isUploading ? (
        <UploadProgress {...upload} />
      ) : (
        <span>
          Upload<NotOnNarrow> replays</NotOnNarrow>
        </span>
      )}
      <FileInput upload={upload} />
    </label>
  )
}
