export type LineStyle = { colour: string; isDashed: boolean }

// the match page's four slot colours first, then four more that keep their distance on the page background
const lineColours = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d6589f', '#2fb3c9', '#8f7cf0', '#8fb536']

// the visitor's own line is the only one in the colour of the page's text
export const ownLineStyle: LineStyle = { colour: 'var(--color-strong)', isDashed: false }

// by place in the list. past the last colour they start again dashed, so sixteen players stay apart
export function lineStyleAt(index: number): LineStyle {
  const colour = lineColours[index % lineColours.length] ?? ownLineStyle.colour

  return { colour, isDashed: Math.floor(index / lineColours.length) % 2 === 1 }
}

export const dashPattern = '0.375rem 0.25rem'
