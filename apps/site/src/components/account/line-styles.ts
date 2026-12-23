export type LinePattern = 'solid' | 'dashed' | 'dotted'
export type LineStyle = { colour: string; pattern: LinePattern }

// the match page's four slot colours first, then four more that keep their distance on the page background
const lineColours = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d6589f', '#2fb3c9', '#8f7cf0', '#8fb536']
const patterns: LinePattern[] = ['solid', 'dashed', 'dotted']

// the visitor's own line is the only one in the colour of the page's text
export const ownLineStyle: LineStyle = { colour: 'var(--color-strong)', pattern: 'solid' }

// by place in the list. past the last colour they start again dashed and then dotted, which keeps every pin an
// account can have apart
export function lineStyleAt(index: number): LineStyle {
  const colour = lineColours[index % lineColours.length] ?? ownLineStyle.colour
  const pattern = patterns[Math.floor(index / lineColours.length) % patterns.length] ?? 'solid'

  return { colour, pattern }
}

export const strokeDashes: Record<LinePattern, string | undefined> = {
  solid: undefined,
  dashed: '0.375rem 0.25rem',
  dotted: '0.0625rem 0.3125rem',
}

// the frame of a face, in the pattern of its line
export function faceOutline({ colour, pattern }: LineStyle): string {
  return `0.125rem ${pattern} ${colour}`
}
