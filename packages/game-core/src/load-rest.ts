import type { GameFiles } from './game-files'
import { GAME_FILES } from './game-files'
import { readPack } from './pack'
import type { PackReader } from './pack-reader'
import { createPackReader } from './pack-reader'

type RestOptions = { retryAfterMs: number[]; isClosed: () => boolean }

const wait = (ms: number) => {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })
}

// the part of the save that comes in while the game is on. a game goes on without it, only slower where it needs some
// of it, so a connection that fails each time is no error
export async function loadRest(
  files: GameFiles,
  { retryAfterMs, isClosed }: RestOptions,
): Promise<PackReader | undefined> {
  for (const waitMs of [0, ...retryAfterMs]) {
    if (waitMs > 0) {
      await wait(waitMs)
    }

    if (isClosed()) {
      return undefined
    }

    try {
      return createPackReader(readPack(await files.read(GAME_FILES.rest)))
    } catch {
      // the next round tries again
    }
  }

  return undefined
}
