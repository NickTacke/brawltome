import { FileInput } from './FileInput'
import type { ReplayUpload } from './use-replay-upload'

// where a first upload goes, and where the game keeps the files
export function DropHere({ upload }: { upload: ReplayUpload }) {
  return (
    <label className="mb-6 flex h-20 cursor-pointer flex-wrap content-center items-baseline justify-center gap-x-4 rounded-control border border-dashed border-line text-center transition-colors hover:border-soft/40 hover:bg-white/[0.04] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary">
      <span className="font-bold text-strong">{upload.isUploading ? 'Uploading…' : 'Drop your replays here'}</span>
      <span className="text-sm text-soft max-sm:w-full">BrawlhallaReplays, in your user folder</span>
      <FileInput upload={upload} />
    </label>
  )
}
