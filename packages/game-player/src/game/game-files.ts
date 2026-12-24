// what a game's address holds. a patch has its own address, so its files never change
export const GAME_FILES = {
  about: 'game.json',
  module: 'game.wasm',
  // the part of the saved memory play starts with, the part that comes in during it, and all of it to take the odd
  // missing piece from
  save: 'save.bin',
  more: 'more.bin',
  whole: 'whole.bin',
  art: 'art/',
  combos: 'combos/',
} as const

export function gameFileUrl(gameUrl: string, file: string): string {
  const base = gameUrl.endsWith('/') ? gameUrl : `${gameUrl}/`

  return `${base}${file}`
}
