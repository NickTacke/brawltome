export type { PlayerAppearance } from './src/types'

const CURRENT_ONE_VS_ONE_PLATINUM_MIN_RATING = 1680
const CURRENT_ONE_VS_ONE_DIAMOND_MIN_RATING = 2000

export type CurrentOneVsOneBracket = 'Platinum' | 'Diamond+'

export function currentOneVsOneBracket(rating: number): CurrentOneVsOneBracket | null {
  if (!Number.isSafeInteger(rating) || rating < CURRENT_ONE_VS_ONE_PLATINUM_MIN_RATING) {
    return null
  }

  return rating < CURRENT_ONE_VS_ONE_DIAMOND_MIN_RATING ? 'Platinum' : 'Diamond+'
}

export {
  createLegendReferenceIndex,
  type LegendReference,
  legendAvatarUrl,
  legendSlug,
  normalizeWeaponName,
} from './src/reference-data'

import { hurtboxes } from './src/generated/hurtboxes'
import { legends } from './src/generated/legends'
import { levels } from './src/generated/levels'
import { powers } from './src/generated/powers'
import { skins } from './src/generated/skins'
import { legendAvatarUrl, legendSlug } from './src/reference-data'
import type { Hurtbox, Legend, LevelMeta, PlayerAppearance, Power } from './src/types'

export { hurtboxes, legends, powers }

const legendById = new Map(legends.map((l) => [l.heroId, l]))
const levelById = new Map(levels.map((l) => [l.levelId, l]))
const powerById = new Map(powers.map((p) => [p.powerId, p]))
const hurtboxByName = new Map(hurtboxes.map((h) => [h.hurtboxName, h]))
const skinById = new Map(skins.map((skin) => [skin.skinId, skin]))

export const getLegendById = (id: number): Legend | undefined => legendById.get(id)
export const getLevelById = (id: number): LevelMeta | undefined => levelById.get(id)
export const getPowerById = (id: number): Power | undefined => powerById.get(id)
export const getHurtboxByName = (name: string): Hurtbox | undefined => hurtboxByName.get(name)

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
