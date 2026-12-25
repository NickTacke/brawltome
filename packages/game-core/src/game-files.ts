// where a game's files come from. a patch has its own, so they never change
export const GAME_FILES = {
  about: 'game.json',
  module: 'game.wasm',
  // the memory of the game as it was saved, with a match about to start
  save: 'save.bin',
} as const

export type GameFile = (typeof GAME_FILES)[keyof typeof GAME_FILES]

export type OnPiece = (piece: Uint8Array) => void

export type GameFiles = {
  // for messages: an address or a folder
  name: string
  // onPiece gets what is in of it, piece by piece, where it comes in pieces
  read: (file: GameFile, onPiece?: OnPiece) => Promise<ArrayBuffer>
}
