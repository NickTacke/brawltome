import { legends } from '@brawltome/game-data/legends'
import { readableLegendName } from '@brawltome/game-data/reference-data'

// the game data also has entries that aren't a legend, such as random. they have no weapons
const playableLegends = legends.filter(({ weaponOne }) => weaponOne !== '')

// 'Wu Shang', 'wu-shang' and 'wushang' are one legend, and so are 'Bödvar' and 'bodvar'
function lettersOf(name: string): string {
  return name
    .normalize('NFD')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]/g, '')
}

export const legendNotFound = { status: 404, message: 'No legend has this name or id' }

type LegendReference = { id: number; name: string }

const legendReferences: LegendReference[] = playableLegends.map(({ heroId, displayName }) => ({
  id: heroId,
  name: readableLegendName(displayName),
}))

const legendById = new Map(legendReferences.map((legend) => [String(legend.id), legend]))
const legendByLetters = new Map(legendReferences.map((legend) => [lettersOf(legend.name), legend]))

export function findLegend(idOrName: string): LegendReference | null {
  return legendById.get(idOrName) ?? legendByLetters.get(lettersOf(idOrName)) ?? null
}
