// a mark that plays a clip lights up under the pointer, and has a ring when the keyboard is on it
export const markPress =
  'cursor-pointer outline-none transition-[filter] duration-100 hover:brightness-150 active:brightness-125 focus-visible:z-10 focus-visible:brightness-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

// the same for marks made of text and pictures, on the room around them
export const cardPress =
  'cursor-pointer rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary'

// the picture in one of those
export const picturePress = 'transition-[filter] duration-150 group-hover:brightness-110'
