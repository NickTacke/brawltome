import { formatWhole } from '../../lib'
import type { MetaLegend } from '../../server/load-meta-legends'
import { LegendTile } from './LegendTile'
import { legendDisplayName } from './legend-display-name'
import { SectionHeader } from './SectionHeader'

function MetaLegendTile({ legend }: { legend: MetaLegend }) {
  const name = legendDisplayName(legend.legendNameKey)
  const sharePercent = (legend.gameShare * 100).toFixed(1)
  const winPercent = (legend.winRate * 100).toFixed(1)
  const players = formatWhole(legend.playerCount)
  const detail = `${name} · ${sharePercent}% of games at 2200+ · ${players} players · ${winPercent}% win rate`

  return (
    <LegendTile
      legendNameKey={legend.legendNameKey}
      name={name}
      title={detail}
      share={legend.gameShare}
      shareStyle="font-bold text-strong"
    />
  )
}

// the legends players rated 2200+ play most this season
export function MetaLegends({ legends }: { legends: MetaLegend[] }) {
  return (
    <section className="min-w-0">
      <SectionHeader title="Meta legends" action={<span className="text-sm text-soft">Share of games at 2200+</span>} />
      <div className="mt-4 grid grid-cols-5 gap-x-2 gap-y-4 sm:grid-cols-9">
        {legends.map((legend) => (
          <MetaLegendTile key={legend.legendNameKey} legend={legend} />
        ))}
      </div>
    </section>
  )
}
