import { Link } from '@tanstack/react-router'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { widePage } from './BoardView'
import { StatsHeader } from './StatsHeader'
import { stats } from './stats-data'

const totals = [
  { value: '1.15 billion', label: 'games played' },
  { value: '2.82 billion', label: 'KOs' },
  { value: '198 million', label: 'self-destructs' },
  { value: '5,576 years', label: 'in matches' },
]

const legendRecords = [
  { key: 'thatch', brawlhallaId: 8273035, name: 'Mrs. Nesbitt', games: 276295 },
  { key: 'orion', brawlhallaId: 36096029, name: 'EVERYDAYCHAMPION', games: 101768 },
  { key: 'yumiko', brawlhallaId: 3540146, name: 'IRIS | Fezaru80', games: 101385 },
  { key: 'rayman', brawlhallaId: 40929290, name: 'BobHeth_KoS', games: 87224 },
]

function PlayerName({ id, name, className }: { id: number; name: string; className: string }) {
  return (
    <Link
      to="/player/$id"
      params={{ id: String(id) }}
      className={`block truncate font-bold text-strong hover:text-primary ${className}`}
    >
      {name}
    </Link>
  )
}

export function RecordsView() {
  return (
    <div className={widePage}>
      <StatsHeader view="records" note="Lifetime, all modes, from 77,413 player profiles" />
      <div className="mt-10 grid grid-cols-2 gap-8 xl:grid-cols-4">
        {totals.map((total) => (
          <div key={total.label}>
            <div className="numeric text-5xl font-bold tracking-tight text-strong">{total.value}</div>
            <div className="mt-2 text-lg text-soft">{total.label}</div>
          </div>
        ))}
      </div>
      <h2 className="mt-14 text-xl font-bold text-strong">Most games on one legend</h2>
      <div className="mt-4 grid gap-8 md:grid-cols-2 xl:grid-cols-4">
        {legendRecords.map((record) => (
          <div key={record.key} className="flex items-end gap-4">
            <img
              src={legendAvatarUrl(record.key)}
              alt={record.key}
              className="size-36 rounded-xl bg-raised object-cover"
            />
            <div className="min-w-0 pb-1">
              <div className="numeric text-3xl font-bold tracking-tight text-strong">
                {record.games.toLocaleString('en-GB')}
              </div>
              <PlayerName id={record.brawlhallaId} name={record.name} className="mt-1" />
            </div>
          </div>
        ))}
      </div>
      <h2 className="mt-14 text-xl font-bold text-strong">Most KOs with each weapon</h2>
      <div className="mt-4 grid gap-x-8 gap-y-5 md:grid-cols-3 xl:grid-cols-5">
        {stats.weaponKings.map((king) => (
          <div key={king.weapon} className="flex items-center gap-3">
            <img
              src={`/images/weapons/${king.weapon}.svg`}
              alt={king.weapon}
              title={king.weapon}
              className="size-14 shrink-0"
            />
            <div className="min-w-0">
              <div className="numeric text-xl font-bold text-strong">{king.kos.toLocaleString('en-GB')}</div>
              <PlayerName id={king.brawlhallaId} name={king.name} className="text-sm" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
