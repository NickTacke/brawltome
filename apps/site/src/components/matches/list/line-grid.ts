// the player's side, the score, the other side. from a desk both wings are equally wide, so the scores stand in one
// line down the middle of the page; narrower than that the player's wing is as wide as it needs and the other side
// gets the rest
export const wideColumns =
  'md:grid-cols-[17.5rem_5rem_minmax(0,1fr)] md:gap-x-4 lg:grid-cols-[20.5rem_6rem_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_6rem_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,1fr)_6.5rem_minmax(0,1fr)]'

export const lineGrid = `grid grid-cols-[4.125rem_3.75rem_minmax(0,1fr)] items-center gap-x-2.5 ${wideColumns}`

// a head over the lines, its second part above their scores. a phone's score stands too far left for a name beside it
export const headGrid = `flex items-center justify-between gap-x-4 md:grid ${wideColumns}`

// against the score, and as wide on every line so what stands before it lines up. from a desk on a long map name takes
// what it needs from it
export const leadWidth = 'w-full xl:shrink md:w-[12.5rem] lg:w-[14rem] xl:w-[13.5rem] min-[105rem]:w-[13.75rem]'

// a side of one needs less: below a desk its face says it all, and up to the widest layout its legend's name is short.
// the match has the rest
export const aloneWidth = 'xl:w-[9rem] min-[105rem]:w-[13.75rem]'
