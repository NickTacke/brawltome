import type { RankedRegion } from './regions'
import { statsRegions } from './regions'

const continentRegions: Record<string, RankedRegion> = {
  America: 'US-E',
  Asia: 'SEA',
  Australia: 'AUS',
  Pacific: 'AUS',
}

// cities that play on another server than most of their continent
const citiesByRegion: Partial<Record<RankedRegion, string>> = {
  'US-W': 'Los_Angeles Vancouver Tijuana Phoenix Denver Boise Edmonton Anchorage Honolulu',
  BRZ: 'Sao_Paulo Bahia Fortaleza Recife Belem Manaus Cuiaba Campo_Grande Porto_Velho Rio_Branco Maceio Araguaina Buenos_Aires Montevideo Asuncion Santiago La_Paz',
  ME: 'Dubai Riyadh Bahrain Qatar Kuwait Baghdad Tehran Muscat Aden Amman Beirut Damascus',
  JPN: 'Tokyo Seoul',
  SA: 'Johannesburg Maputo Harare Gaborone Windhoek Lusaka Maseru Mbabane',
}

const cityRegions = new Map(
  statsRegions.flatMap((region) => (citiesByRegion[region] ?? '').split(' ').map((city) => [city, region] as const)),
)

// the server a visitor most likely plays on, only used to put their row first
export function likelyRegion(timeZone: string): RankedRegion {
  const parts = timeZone.split('/')

  return cityRegions.get(parts.at(-1) ?? '') ?? continentRegions[parts[0] ?? ''] ?? 'EU'
}
