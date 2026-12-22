// a batch of replays on its way from the browser to the site's server. multipart drops the time a file was last changed,
// which says when its match was played, so it goes along as a field of its own

export type ReplayBatch = {
  files: File[]
  // in the order of the files; left out when the browser didn't send one for each, as a page from before this doesn't
  lastModifiedMs?: number[]
}

export function writeReplayForm(files: File[]): FormData {
  const form = new FormData()

  for (const file of files) {
    form.append('files', file, file.name)
    form.append('lastModifiedMs', String(file.lastModified))
  }

  return form
}

export function readReplayForm(form: FormData): ReplayBatch {
  const files = form.getAll('files').filter((value): value is File => value instanceof File)
  const lastModifiedMs = form.getAll('lastModifiedMs').map(Number)
  const isComplete = lastModifiedMs.length === files.length && lastModifiedMs.every(Number.isFinite)

  return isComplete ? { files, lastModifiedMs } : { files }
}
