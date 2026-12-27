// how much decoded sound is kept, more only when what is needed next takes more, which the level's music can
const KEPT_BYTES = 64 * 1024 * 1024

export type FilesUser = 'sounds' | 'music'

export type Files = {
  // the file ready to play, or nothing while it is on its way or when it failed
  ready: (file: string) => AudioBuffer | undefined
  // gets the files and has them decoded, in place of those the same user asked for before. they stay until then
  prepare: (user: FilesUser, files: string[]) => void
  // gets the files without decoding them
  fetch: (files: string[]) => void
  // lets files that failed be asked for again
  retry: () => void
}

export type FilesOptions = {
  context: BaseAudioContext
  urlOf: (file: string) => string
  // hears of the first file that fails, not of each, as they mostly fail together
  onError: (error: Error) => void
  // ends what is still on its way
  signal?: AbortSignal
  fetchBytes?: (url: string, signal?: AbortSignal) => Promise<ArrayBuffer>
}

async function fetchFile(url: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal })

  if (!response.ok) {
    throw new Error(`load the sound ${url}: status ${response.status}`)
  }

  return response.arrayBuffer()
}

const bytesOf = (buffer: AudioBuffer) => buffer.length * buffer.numberOfChannels * 4

// createFiles loads sound files and keeps the ones used last decoded, since a whole match's take hundreds of MB that way
export function createFiles(options: FilesOptions): Files {
  const { context, urlOf, onError, signal, fetchBytes = fetchFile } = options
  const fetched = new Map<string, Promise<ArrayBuffer>>()
  // in the order they were last asked for
  const decoded = new Map<string, AudioBuffer>()
  const decoding = new Set<string>()
  const failed = new Set<string>()
  const needed = new Map<FilesUser, Set<string>>()

  const isNeeded = (file: string) => [...needed.values()].some((files) => files.has(file))

  const load = (file: string): Promise<ArrayBuffer> => {
    const known = fetched.get(file)

    if (known) {
      return known
    }

    const loading = fetchBytes(urlOf(file), signal)

    fetched.set(file, loading)

    loading.catch((error: unknown) => {
      const isFirst = failed.size === 0

      failed.add(file)
      fetched.delete(file)

      if (isFirst && !signal?.aborted) {
        onError(error instanceof Error ? error : new Error(String(error)))
      }
    })

    return loading
  }

  const dropOldest = () => {
    let total = [...decoded.values()].reduce((sum, buffer) => sum + bytesOf(buffer), 0)

    for (const [file, buffer] of decoded) {
      if (total <= KEPT_BYTES) {
        return
      }

      if (!isNeeded(file)) {
        decoded.delete(file)
        total -= bytesOf(buffer)
      }
    }
  }

  const decode = async (file: string) => {
    decoding.add(file)

    try {
      const bytes = await load(file)

      // decoding empties what it is given
      decoded.set(file, await context.decodeAudioData(bytes.slice(0)))
      dropOldest()
    } catch {
      // a file that can't be fetched was told already, and one the browser can't decode stays silent
      failed.add(file)
    } finally {
      decoding.delete(file)
    }
  }

  const ready = (file: string) => {
    const buffer = decoded.get(file)

    if (buffer) {
      decoded.delete(file)
      decoded.set(file, buffer)
    }

    return buffer
  }

  return {
    ready,
    prepare: (user, files) => {
      needed.set(user, new Set(files))

      for (const file of files) {
        if (!ready(file) && !decoding.has(file) && !failed.has(file)) {
          void decode(file)
        }
      }
    },
    fetch: (files) => {
      for (const file of files) {
        void load(file).catch(() => undefined)
      }
    },
    retry: () => failed.clear(),
  }
}
