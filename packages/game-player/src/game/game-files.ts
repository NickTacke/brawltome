// what a game's address holds next to the game itself, which is for game-core
export const GAME_FILES = {
  about: 'game.json',
  art: 'art/',
  combos: 'combos/',
} as const

export function gameFileUrl(gameUrl: string, file: string): string {
  const base = gameUrl.endsWith('/') ? gameUrl : `${gameUrl}/`

  return `${base}${file}`
}
