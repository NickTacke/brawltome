// stripes reach slightly past the text, so the table is pulled out by the same amount its cells are padded
export const stripedTableStyle = '-mx-3 w-[calc(100%+1.5rem)] table-fixed text-body'

const stripedRowBase =
  'group relative [&:nth-child(even)>td]:bg-black/[0.05] hover:[&>td]:bg-white/[0.05] [&>td:first-child]:rounded-l-md [&>td:last-child]:rounded-r-md'

export const stripedRowStyle = `h-14 sm:h-12 ${stripedRowBase}`

export const columnLabelStyle =
  'h-10 px-3 align-middle text-[0.6875rem] leading-none font-bold tracking-wide whitespace-nowrap text-soft uppercase'

// stretches a link over its whole row, the row has to be relative
export const rowLinkStyle = 'after:absolute after:inset-0'

// lifts what has a click or a note of its own over the row's link. one with its note open goes over the rows below
// it, also after a tap, which safari doesn't count as focus
export const aboveRowLinkStyle = 'relative z-10 hover:z-20 focus-within:z-20 has-[[aria-expanded=true]]:z-20'

// the link covers its whole row
export const nameLinkStyle = `block truncate text-base font-semibold text-strong transition-colors group-hover:text-primary ${rowLinkStyle}`

export const skeletonBarStyle = 'block h-3 animate-pulse rounded-sm bg-white/[0.06]'

export const skeletonAvatarStyle = 'block size-9 shrink-0 animate-pulse rounded-md bg-white/[0.06]'
