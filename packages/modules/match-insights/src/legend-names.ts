import { getLegendById, legends } from '@brawltome/game-data/legends'
import { legendSlug } from '@brawltome/game-data/reference-data'

// the line names a legend in capitals, and by its internal name for some, so the name is taken from the game data by
// its id. a legend newer than the game data keeps the line's name

function capitalisedWords(name: string): string {
  const words = name.toLowerCase().split(' ')

  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}

export function legendNamesOf(legend: { id: number; name: string }): { legendKey: string; legendName: string } {
  const name = getLegendById(legend.id)?.displayName ?? legend.name

  return { legendKey: legendSlug(legend.id, name), legendName: capitalisedWords(name) }
}

// 'BÖDVAR' → ['bödvar', 'bodvar'], as few keyboards have an ö
function spellingsOf(name: string): string[] {
  const lowered = name.toLowerCase()

  return [lowered, lowered.normalize('NFD').replaceAll(/\p{Mark}/gu, '')]
}

// the legends shown with this text in their name, and every legend the game data knows: only for the others does the
// name in the line count
export function legendIdsNamed(text: string): { named: number[]; known: number[] } {
  const lowered = text.toLowerCase()

  const named = legends.filter((legend) =>
    spellingsOf(legend.displayName).some((spelling) => spelling.includes(lowered)),
  )

  return { named: named.map((legend) => legend.heroId), known: legends.map((legend) => legend.heroId) }
}
