// short screens lose a little air, so the whole column still fits while it stays in view
export const sectionTitle = 'flex h-9 items-center text-xl font-bold text-strong xl:[@media(max-height:880px)]:h-7'
export const sectionBody = 'mt-3 xl:[@media(max-height:880px)]:mt-1'
// the small capitals of a label, without a colour, for a label that is coloured by what it says
export const smallCaps = 'text-[0.6875rem] font-bold tracking-wide uppercase'
export const statLabel = `${smallCaps} text-soft`
// a column's label, over a row that is a grid
export const columnLabel = `${statLabel} text-left leading-none whitespace-nowrap`
