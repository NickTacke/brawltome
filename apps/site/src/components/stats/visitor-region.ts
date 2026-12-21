import type { RankedRegion } from './stats-regions'

const continentRegions: Record<string, RankedRegion> = {
  America: 'US-E',
  Asia: 'SEA',
  Australia: 'AUS',
  Pacific: 'AUS',
}

// cities that play on another server than most of their continent
const citiesByRegion: Array<[region: RankedRegion, cities: string]> = [
  ['US-W', 'Los_Angeles Vancouver Tijuana Phoenix Denver Boise Edmonton Anchorage Honolulu'],
  [
    'BRZ',
    'Sao_Paulo Bahia Fortaleza Recife Belem Manaus Cuiaba Campo_Grande Porto_Velho Rio_Branco Maceio Araguaina Buenos_Aires Cordoba Mendoza Salta Tucuman Ushuaia Montevideo Asuncion Santiago Punta_Arenas La_Paz',
  ],
  [
    'ME',
    'Dubai Riyadh Bahrain Qatar Kuwait Baghdad Tehran Muscat Aden Amman Beirut Damascus Jerusalem Baku Tbilisi Yerevan',
  ],
  ['EU', 'Nicosia Famagusta Yekaterinburg Omsk Novosibirsk Krasnoyarsk'],
  ['JPN', 'Tokyo Seoul'],
  ['SA', 'Johannesburg Maputo Harare Gaborone Windhoek Lusaka Maseru Mbabane'],
]

const cityRegions = new Map(
  citiesByRegion.flatMap(([region, cities]) => cities.split(' ').map((city) => [city, region] as const)),
)

// the server a visitor most likely plays on, only used to put their row first
export function likelyRegion(timeZone: string): RankedRegion {
  const parts = timeZone.split('/')

  return cityRegions.get(parts.at(-1) ?? '') ?? continentRegions[parts[0] ?? ''] ?? 'EU'
}
