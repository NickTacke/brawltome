const letters = 3

// a name as the game shortens it over a player: the first three letters after the clan tag, "TTM | HAKAI" as HAK
export function shortNameOf(name: string): string {
  const withoutTag = name.slice(name.lastIndexOf('|') + 1)
  const shown = withoutTag.trim() === '' ? name : withoutTag

  // whole characters, so an emoji isn't cut in half
  return Array.from(shown.replaceAll(/\s/g, '')).slice(0, letters).join('').toUpperCase()
}
