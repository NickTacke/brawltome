import type { MostPlayedLegend } from '../../server/load-most-played-legends'
import { LegendTile } from './LegendTile'
import { legendDisplayName } from './legend-display-name'
import { SectionHeader } from './SectionHeader'

function LegendShare({ legend: { legendNameKey, share } }: { legend: MostPlayedLegend }) {
  const name = legendDisplayName(legendNameKey)

  return <LegendTile legendNameKey={legendNameKey} name={name} title={name} share={share} shareStyle="text-soft" />
}

export function MostPlayedLegends({ legends }: { legends: MostPlayedLegend[] }) {
  return (
    <section className="min-w-0">
      <SectionHeader title="Most played legends" action={<span className="text-sm text-soft">This season</span>} />
      <div className="mt-4 grid grid-cols-5 gap-x-2 gap-y-4 sm:grid-cols-9">
        {legends.map((legend) => (
          <LegendShare key={legend.legendNameKey} legend={legend} />
        ))}
      </div>
    </section>
  )
}
