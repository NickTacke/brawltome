import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { basename, join } from 'node:path'
import { isRecord } from './json'

// what a bh-native process plays replays with: one patch's game folder, or a library of many patches, which loads a
// patch's game when a replay needs it

export type GameSource = {
  // its folder or file, for logs
  path: string
  // the one patch it plays, by its folder's name; null for a library
  patch: string | null
  // what follows `bhnative` on the command line
  args: string[]
  // what it prints on stderr once it takes replays
  readyText: string
}

export function gameFolderSource(gameFolder: string): GameSource {
  return {
    path: gameFolder,
    patch: basename(gameFolder),
    args: ['replay', gameFolder, '--stdin'],
    readyText: 'the game has started',
  }
}

// keeps one game loaded, so it takes the memory of one process
export function librarySource(libraryPath: string): GameSource {
  return {
    path: libraryPath,
    patch: null,
    args: ['replay', '--library', libraryPath, '--stdin', '--games-kept', '1'],
    readyText: 'the library is ready',
  }
}

// null without a library. the art export looks for a patch's game in <gameRoot>/<patch>, so a library with its games
// anywhere else is refused here, not when the first match is drawn
export function readLibraryPatches(libraryPath: string, gameRoot: string): string[] | null {
  const text = readIfThere(libraryPath)

  if (text === null) {
    return null
  }

  const library: unknown = JSON.parse(text)

  if (!isRecord(library) || !Array.isArray(library.games)) {
    throw new Error(`${libraryPath} lists no games`)
  }

  return library.games.map((game: unknown) => {
    if (!isRecord(game) || typeof game.patch !== 'string' || typeof game.folder !== 'string') {
      throw new Error(`${libraryPath} has a game without a patch or a folder`)
    }

    const expected = join(gameRoot, game.patch)

    if (!existsSync(expected)) {
      throw new Error(`${libraryPath} has patch ${game.patch}, and ${expected} is missing`)
    }

    // bh-native writes a folder down with its links followed
    if (game.folder !== realpathSync(expected)) {
      throw new Error(`${libraryPath} has patch ${game.patch} in ${game.folder}, not in ${expected}`)
    }

    return game.patch
  })
}

function readIfThere(path: string): string | null {
  try {
    return readFileSync(path, 'utf8')
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') {
      return null
    }

    throw error
  }
}
