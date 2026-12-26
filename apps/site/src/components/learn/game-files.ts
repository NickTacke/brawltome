// what the page shows from the game's address besides the game: pictures and moments
const fileUrl = (gameUrl: string, path: string) => `${gameUrl.replace(/\/$/, '')}/${path}`

export const codexListUrl = (gameUrl: string) => fileUrl(gameUrl, 'codex/list.json')
// a string at its second hit, twice as wide as high
export const stillUrl = (gameUrl: string, id: string) => fileUrl(gameUrl, `codex/stills/${id}.webp`)
// the first picture of what loops, 16 by 9
export const startUrl = (gameUrl: string, id: string) => fileUrl(gameUrl, `codex/starts/${id}.webp`)
export const momentUrl = (gameUrl: string, id: string) => fileUrl(gameUrl, `codex/moments/${id}.json`)
export const momentArtUrl = fileUrl
