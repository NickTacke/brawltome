import { createLegendReferenceIndex, legendSlug, legends, normalizeWeaponName } from '@brawltome/game-data'

export type CareerLegendReference = {
  legendId: number
  legendNameKey: string
  weaponOne: string
  weaponTwo: string
}

const legendReferences = createLegendReferenceIndex(
  legends
    .filter(({ displayName, weaponOne, weaponTwo }) => displayName && weaponOne && weaponTwo)
    .map((legend) => ({
      legendId: legend.heroId,
      legendNameKey: legendSlug(legend.heroId, legend.displayName),
      bioName: legend.displayName,
      weaponOne: legend.weaponOne,
      weaponTwo: legend.weaponTwo,
    })),
)

export function resolveCareerLegend(legendId: number, legendNameKey: string): CareerLegendReference | null {
  const byId = legendReferences.getById(legendId)
  const byKey = legendReferences.getByKey(legendNameKey)

  if (!byId || !byKey || byId.legendId !== byKey.legendId || byId.legendNameKey !== byKey.legendNameKey) {
    return null
  }

  return {
    legendId: byId.legendId,
    legendNameKey: byId.legendNameKey,
    weaponOne: normalizeWeaponName(byId.weaponOne),
    weaponTwo: normalizeWeaponName(byId.weaponTwo),
  }
}
