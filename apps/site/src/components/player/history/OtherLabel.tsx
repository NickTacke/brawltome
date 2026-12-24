// percent of the height a label over the line needs
const roomAbove = 15
const roomAboveWithTeam = 25
const gap = '0.375rem'

type OtherLabelProps = { depth: number; children: string; team: string | null }

// names a line drawn over the graph, under the line where it would run out of the top
export function OtherLabel({ depth, children, team }: OtherLabelProps) {
  const isUnder = depth < (team ? roomAboveWithTeam : roomAbove)
  const place = isUnder ? { top: `calc(${depth}% + ${gap})` } : { bottom: `calc(${100 - depth}% + ${gap})` }

  return (
    <span className="numeric absolute right-0 max-w-full rounded bg-ink/80 px-1.5 text-right text-strong" style={place}>
      <span className="block truncate text-sm font-bold">{children}</span>
      {team && <span className="block truncate text-xs leading-4 font-semibold">With {team}</span>}
    </span>
  )
}
