// where a game's files come from. a patch has its own, so they never change
export const GAME_FILES = {
  about: 'game.json',
  module: 'game.wasm',
  // the part of the saved memory play starts with, the part it needs later, and all of it to take the odd missing piece
  // from
  save: 'save.bin',
  more: 'more.bin',
  whole: 'whole.bin',
} as const

export type GameFile = (typeof GAME_FILES)[keyof typeof GAME_FILES]

export type GameFiles = {
  // for messages: an address or a folder
  name: string
  read: (file: GameFile) => Promise<ArrayBuffer>
  // a piece of the whole save, at once: the game asks for it halfway through a step and can't wait for a promise
  readPiece: (address: number, length: number) => Uint8Array
  // lets go of what it took to read them
  close?: () => void
}
