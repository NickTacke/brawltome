// what a visitor's browser says of them

// not every browser has it, and typescript has none of it
type WithConnection = Navigator & { connection?: { saveData?: boolean } }

// a phone has no keys to play with, so there it is only to watch
export const canPlay = () => !matchMedia('(pointer: coarse)').matches

const wantsLessData = () => (navigator as WithConnection).connection?.saveData === true

export const mayPreload = () => canPlay() && !wantsLessData()
