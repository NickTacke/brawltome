const letters = 3

// a name as the game shortens it over a player: the first three letters after the clan tag, "TTM | HAKAI" as HAK
export function shortNameOf(name: string): string {
  const withoutTag = name.slice(name.lastIndexOf('|') + 1)
  const shown = (withoutTag.trim() === '' ? name : withoutTag).replaceAll(/[\s|]/g, '')
  // the game leaves out what its font has no letter for: "ﾒsenju" is SEN
  const latin = shown.replaceAll(/[^!-\u024f]/g, '')

  // upper case first, since one letter can become two: "ß" is SS
  return Array.from((latin || shown).toUpperCase())
    .slice(0, letters)
    .join('')
}
