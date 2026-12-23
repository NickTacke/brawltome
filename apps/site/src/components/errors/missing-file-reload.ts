type MissingFileReloadOptions = {
  readReloadTimes: () => string | null
  saveReloadTimes: (times: string) => void
  now: () => number
  currentPage: () => string
  schedule: (reload: () => void, delayMs: number) => void
  reload: () => void
}

// how the browsers say that a script of the page isn't there
const missingFileMessages = [
  'Failed to fetch dynamically imported module',
  'error loading dynamically imported module',
  'Importing a module script failed',
]

// the second one waits out a deploy, in which the old and the new release answer side by side for a few seconds
const reloadDelaysMs = [0, 5_000]
// far longer than any file takes to fail, or a slow one is forgotten before the next load fails and the tab never stops
const forgetAfterMs = 600_000

function isMissingFile(thrown: unknown): boolean {
  return thrown instanceof Error && missingFileMessages.some((message) => thrown.message.startsWith(message))
}

function recentTimes(saved: string | null, now: number): number[] {
  const times = (saved ?? '').split(',').map(Number)

  return times.filter((time) => time > 0 && now - time < forgetAfterMs)
}

// a tab from before a deploy asks for files that are gone, and only a reload brings the new ones. the router does that
// once per message for as long as the tab lives, and safari's message is always the same
export function createMissingFileReload(options: MissingFileReloadOptions) {
  let isReloading = false

  // a visitor who went on to another page in the meantime isn't stuck anymore
  function reloadIfStillThere(failedPage: string): () => void {
    return () => {
      if (options.currentPage() === failedPage) {
        options.reload()

        return
      }

      isReloading = false
    }
  }

  return function reloadWhenFileIsMissing(thrown: unknown): void {
    if (isReloading || !isMissingFile(thrown)) {
      return
    }

    try {
      const now = options.now()
      const times = recentTimes(options.readReloadTimes(), now)
      const delayMs = reloadDelaysMs[times.length]

      if (delayMs === undefined) {
        return
      }

      // saved first: a tab that can't remember its reloads would never stop
      options.saveReloadTimes([...times, now].join(','))
      isReloading = true
      options.schedule(reloadIfStillThere(options.currentPage()), delayMs)
    } catch {
      // without storage the page keeps showing its error
    }
  }
}
