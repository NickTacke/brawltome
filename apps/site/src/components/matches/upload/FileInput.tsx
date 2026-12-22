import type { ChangeEvent } from 'react'
import type { ReplayUpload } from './use-replay-upload'

// the file picker of the label it stands in
export function FileInput({ upload }: { upload: ReplayUpload }) {
  function onPick(event: ChangeEvent<HTMLInputElement>) {
    void upload.upload([...(event.target.files ?? [])])
    event.target.value = ''
  }

  return (
    <input type="file" accept=".replay" multiple className="sr-only" onChange={onPick} disabled={upload.isUploading} />
  )
}
