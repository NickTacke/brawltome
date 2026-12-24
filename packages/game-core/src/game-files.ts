// where a game's files come from. a patch has its own, so they never change
export const GAME_FILES = {
  about: 'game.json',
  module: 'game.wasm',
  // the part of the saved memory every fight needs, and the part that some do
  save: 'save.bin',
  more: 'more.bin',
  // what hardly any fight needs. it comes in while the game is already on
  rest: 'rest.bin',
} as const

// all of the saved memory is there too, cut in pieces, for the odd one the others lack. a piece is small enough to
// come in within a few pictures
export const PIECE_BYTES = 262_144
export const pieceFile = (piece: number) => `whole/${piece}.bin`

export type GameFile = (typeof GAME_FILES)[keyof typeof GAME_FILES]

export type GameFiles = {
  // for messages: an address or a folder
  name: string
  read: (file: GameFile) => Promise<ArrayBuffer>
  // at once: the game asks for a piece halfway through a step and can't wait for a promise
  readPiece: (piece: number) => Uint8Array
  // lets go of what it took to read them
  close?: () => void
}
