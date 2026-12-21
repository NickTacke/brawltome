export const statsRegions = ['US-E', 'US-W', 'EU', 'SEA', 'AUS', 'BRZ', 'JPN', 'ME', 'SA'] as const
export type RankedRegion = (typeof statsRegions)[number]
