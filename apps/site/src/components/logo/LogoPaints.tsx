type Paint = 'fire' | 'tail' | 'light' | 'glow' | 'steel'

export function paintOf(paint: Paint): string {
  return `url(#logo-${paint})`
}

type UpDownProps = { paint: Paint; from: number; to: number; colors: Array<[offset: number, color: string]> }

function UpDown({ paint, from, to, colors }: UpDownProps) {
  return (
    <linearGradient id={`logo-${paint}`} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={from} y2={to}>
      {colors.map(([offset, color]) => (
        <stop key={offset} offset={offset} stopColor={color} />
      ))}
    </linearGradient>
  )
}

export function LogoPaints() {
  return (
    <defs>
      <radialGradient id="logo-fire" gradientUnits="userSpaceOnUse" cx={256} cy={330} r={290}>
        <stop offset={0} stopColor="#57f2dd" />
        <stop offset={0.42} stopColor="#3bdfcc" />
        <stop offset={0.72} stopColor="#33bdbd" />
        <stop offset={1} stopColor="#2b9fb0" />
      </radialGradient>
      <UpDown
        paint="tail"
        from={375}
        to={450}
        colors={[
          [0, '#36aebb'],
          [1, '#2a84a5'],
        ]}
      />
      <UpDown
        paint="light"
        from={380}
        to={414}
        colors={[
          [0, '#f4fffd'],
          [1, '#bff8ee'],
        ]}
      />
      <UpDown
        paint="glow"
        from={300}
        to={110}
        colors={[
          [0, '#e4fffa'],
          [0.55, '#e6fffa'],
          [1, '#b4f6ea'],
        ]}
      />
      <UpDown
        paint="steel"
        from={205}
        to={280}
        colors={[
          [0, '#020505'],
          [0.35, '#0c2f2c'],
          [0.8, '#22716a'],
          [1, '#2f968a'],
        ]}
      />
    </defs>
  )
}
