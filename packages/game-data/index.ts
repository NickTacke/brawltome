export {
  createLegendReferenceIndex,
  type LegendReference,
  legendAvatarUrl,
  legendSlug,
  normalizeWeaponName,
  readableLegendName,
} from './src/reference-data'
export type { PlayerAppearance } from './src/types'

import { legends } from './src/generated/legends'
import { levels } from './src/generated/levels'
import { skins } from './src/generated/skins'
import { legendAvatarUrl, legendSlug } from './src/reference-data'
import type { Legend, LevelMeta, PlayerAppearance } from './src/types'

export { legends }

const legendById = new Map(legends.map((l) => [l.heroId, l]))
const levelById = new Map(levels.map((l) => [l.levelId, l]))
const skinById = new Map(skins.map((skin) => [skin.skinId, skin]))

export const getLegendById = (id: number): Legend | undefined => legendById.get(id)
export const getLevelById = (id: number): LevelMeta | undefined => levelById.get(id)

export function resolvePlayerAppearance(legendId: number, skinId: number): PlayerAppearance {
  const legend = getLegendById(legendId)

  if (!legend) {
    return {
      kind: 'legend',
      legendId,
      skinId,
      name: `Legend ${legendId}`,
      imageUrl: null,
      fallbackImageUrl: null,
      diagnostic: { code: 'unknown_legend', legendId, skinId },
    }
  }

  const baseImageUrl = legendAvatarUrl(legendSlug(legend.heroId, legend.displayName))
  const skin = skinById.get(skinId)

  if (!skin) {
    return {
      kind: 'legend',
      legendId,
      skinId,
      name: legend.displayName,
      imageUrl: baseImageUrl,
      fallbackImageUrl: baseImageUrl,
      diagnostic: { code: 'unknown_skin', legendId, skinId },
    }
  }

  if (skin.legendId !== legendId) {
    return {
      kind: 'legend',
      legendId,
      skinId,
      name: legend.displayName,
      imageUrl: baseImageUrl,
      fallbackImageUrl: baseImageUrl,
      diagnostic: { code: 'skin_legend_mismatch', legendId, skinId },
    }
  }

  if (skin.isCrossover && skin.displayName && skin.imageUrl) {
    return {
      kind: 'crossover',
      legendId,
      skinId,
      name: skin.displayName,
      imageUrl: skin.imageUrl,
      fallbackImageUrl: baseImageUrl,
      diagnostic: null,
    }
  }

  return {
    kind: 'legend',
    legendId,
    skinId,
    name: legend.displayName,
    imageUrl: baseImageUrl,
    fallbackImageUrl: baseImageUrl,
    diagnostic: null,
  }
}
