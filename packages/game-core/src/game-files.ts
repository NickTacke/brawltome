// where a game's files come from. a patch has its own, so they never change
export const GAME_FILES = {
  about: 'game.json',
  module: 'game.wasm',
  // the memory of the game as it was saved, with a match about to start
  save: 'save.bin',
} as const

export type GameFile = (typeof GAME_FILES)[keyof typeof GAME_FILES]

export type GameFiles = {
  // for messages: an address or a folder
  name: string
  read: (file: GameFile) => Promise<ArrayBuffer>
}
