// the same side padding as the guild and player pages
// halved outside the inner max: the css minifier would fold the half into 37.78125rem and round it, which moves the
// page by a pixel in safari
export const rankingPageStyle = 'md:px-[max(0px,calc(2.5rem-max(0px,100vw-75.5625rem)/2))]'

// wider than the site's column, so a row has room for all of a player's numbers
export const wideRankingPageStyle =
  'xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2'
