// by the width of the list and not of the screen, since the page puts your own player beside it on a laptop
export const pinColumnsStyle =
  'grid items-center gap-x-4 px-3 max-md:gap-x-2 grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_7.5rem_4rem_6.5rem] md:@min-[42rem]:grid-cols-[minmax(0,1fr)_7.5rem_6rem_4rem_6.5rem] md:@min-[56rem]:grid-cols-[minmax(0,20fr)_7.5rem_6.5rem_4rem_minmax(0,14fr)_6.5rem]'

export const recordColumnStyle = 'hidden md:@min-[42rem]:block'
export const gamesColumnStyle = 'hidden md:@min-[56rem]:block'
