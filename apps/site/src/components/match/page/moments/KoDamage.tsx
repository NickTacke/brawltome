import { formatDamage } from '../../match-format'
import { damageTextColour } from '../../match-styles'

export function KoDamage({ koDamage, lineHeight }: { koDamage: number; lineHeight: string }) {
  return (
    <span className={`flex shrink-0 items-baseline gap-1.5 ${lineHeight}`}>
      <span className="text-[0.8125rem] font-bold text-strong">KO</span>
      <span className="text-lg font-bold tabular-nums" style={{ color: damageTextColour(koDamage) }}>
        {formatDamage(koDamage)}
      </span>
    </span>
  )
}
