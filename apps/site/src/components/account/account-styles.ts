export const pageStyle = 'xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2'

// one axis through the page: a list on the left and its picture on the right
export const sheetStyle =
  'grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-6 xl:grid-cols-[30rem_minmax(0,1fr)] 2xl:grid-cols-[44rem_minmax(0,1fr)]'

// every picture leaves the same room for its axis and its end marks, so their plots line up
export const plotInsetStyle = 'ml-12 mr-12'

export const sectionTitleStyle = 'text-xl font-bold text-strong'

// the same row as on the leaderboards, for lists that aren't a table
export const listStyle = '-mx-3'
export const listRowStyle = 'h-14 rounded-md px-3 even:bg-black/[0.08] sm:h-12'

export { buttonStyle, iconButtonStyle, quietButtonStyle, rowButtonStyle } from '../button-styles'
