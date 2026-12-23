// a phone shows the player and the elo, a tablet adds the season and the peak. beside the chart a laptop gives those
// up again for the buttons, and a wide screen shows all of it
const wideColumns = 'xl:grid-cols-[minmax(0,1fr)_5.5rem_4rem] 2xl:grid-cols-[minmax(0,1fr)_5.5rem_3.5rem_7rem]'

export const pinColumnsStyle = `grid items-center gap-x-4 grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_3.5rem_7rem] ${wideColumns}`

// its button is always there, so the small screens need a column for it
export const suggestionColumnsStyle = `grid items-center gap-x-4 grid-cols-[minmax(0,1fr)_auto_3.5rem] sm:grid-cols-[minmax(0,1fr)_3.5rem_7rem_3.5rem] ${wideColumns}`

export const besideChartHiddenStyle = 'max-sm:hidden xl:max-2xl:hidden'
