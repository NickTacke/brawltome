import { GAME_FILES as CORE_FILES } from '@brawltome/game-core/internal'

// what a game's address holds next to the game itself, which is for game-core
export const GAME_FILES = {
  about: 'game.json',
  art: 'art/',
  combos: 'combos/',
  exercises: 'exercises/',
} as const

export function gameFileUrl(gameUrl: string, file: string): string {
  const base = gameUrl.endsWith('/') ? gameUrl : `${gameUrl}/`

  return `${base}${file}`
}

export const saveFileUrl = (gameUrl: string) => gameFileUrl(gameUrl, CORE_FILES.save)

// the game itself, about 21 MB
export function coreFileUrls(gameUrl: string): string[] {
  return Object.values(CORE_FILES).map((file) => gameFileUrl(gameUrl, file))
}
