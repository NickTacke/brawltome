import { legends } from '@brawltome/game-data/legends'

// the game data also has entries that aren't a legend, such as random. they have no weapons
const playableLegends = legends.filter(({ weaponOne }) => weaponOne !== '')

// 'Wu Shang', 'wu-shang' and 'wushang' are one legend, and so are 'Bödvar' and 'bodvar'
function lettersOf(name: string): string {
  return name
    .normalize('NFD')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]/g, '')
}

type Legend = (typeof legends)[number]

const legendByIdOrName = new Map<string, Legend>(
  playableLegends.flatMap((legend) => [
    [String(legend.heroId), legend] as const,
    [lettersOf(legend.displayName), legend] as const,
  ]),
)

export function findLegend(idOrName: string): Legend | null {
  return legendByIdOrName.get(lettersOf(idOrName)) ?? null
}
