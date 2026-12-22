import type { ChangeEvent, MouseEvent } from 'react'
import type { ReplayUpload } from './use-replay-upload'

// the file picker of the label it stands in. during an upload it stays focusable, since `disabled` would drop the focus
export function FileInput({ upload }: { upload: ReplayUpload }) {
  function onPick(event: ChangeEvent<HTMLInputElement>) {
    void upload.upload([...(event.target.files ?? [])])
    event.target.value = ''
  }

  function onClick(event: MouseEvent) {
    if (upload.isUploading) {
      event.preventDefault()
    }
  }

  return (
    <input
      type="file"
      accept=".replay"
      multiple
      className="sr-only"
      onClick={onClick}
      onChange={onPick}
      aria-disabled={upload.isUploading}
    />
  )
}
