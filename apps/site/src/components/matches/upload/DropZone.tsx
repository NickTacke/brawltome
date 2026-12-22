import type { DragEvent, ReactNode } from 'react'
import { useState } from 'react'
import type { ReplayUpload } from './use-replay-upload'

// a dragged link or bit of text isn't an upload
function carriesFiles(event: DragEvent): boolean {
  return event.dataTransfer.types.includes('Files')
}

// replay files dropped anywhere on the page are uploaded
export function DropZone({ upload, children }: { upload: ReplayUpload; children: ReactNode }) {
  const [isDragging, setIsDragging] = useState(false)

  function onDragOver(event: DragEvent) {
    if (!carriesFiles(event) || upload.isUploading) {
      return
    }

    event.preventDefault()
    setIsDragging(true)
  }

  // moving between the page's own elements fires a leave too; only leaving the page ends the drag
  function onDragLeave(event: DragEvent) {
    const enteredNode = event.relatedTarget instanceof Node ? event.relatedTarget : null

    if (!event.currentTarget.contains(enteredNode)) {
      setIsDragging(false)
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setIsDragging(false)

    if (!upload.isUploading) {
      void upload.upload([...event.dataTransfer.files])
    }
  }

  return (
    <section
      aria-label="Your matches; drop replay files here to upload them"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className="relative"
    >
      {children}
      {isDragging && (
        <div className="pointer-events-none fixed inset-4 z-50 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-ink/80">
          <span className="text-2xl font-bold text-strong">Drop to upload</span>
        </div>
      )}
    </section>
  )
}
