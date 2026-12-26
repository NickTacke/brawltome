// percent of the height a label over the line needs
const roomAbove = 15
const roomAboveWithTeam = 25
const gap = '0.375rem'
const height = '1.25rem'
const heightWithTeam = '2.25rem'

// the highest and the lowest place of the line where its name stands, in percent from the top
export type LineReach = { top: number; bottom: number }

type OtherLabelProps = { reach: LineReach; children: string; team: string | null }

// names a line drawn over the graph, under the line where it would run out of the top
export function OtherLabel({ reach, children, team }: OtherLabelProps) {
  const isUnder = reach.top < (team ? roomAboveWithTeam : roomAbove)
  const lowest = `100% - ${team ? heightWithTeam : height}`

  const place = isUnder
    ? { top: `min(${reach.bottom}% + ${gap}, ${lowest})` }
    : { bottom: `calc(${100 - reach.top}% + ${gap})` }

  return (
    <span className="numeric absolute right-0 max-w-full rounded bg-ink/80 px-1.5 text-right text-strong" style={place}>
      <span className="block truncate text-sm font-bold">{children}</span>
      {team && <span className="block truncate text-xs leading-4 font-semibold">With {team}</span>}
    </span>
  )
}
