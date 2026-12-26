// how big a player's panel is: the fewer players, the more room each has
export type PanelSize = 'large' | 'medium' | 'small'

export function panelSizeOf(playerCount: number): PanelSize {
  if (playerCount <= 2) {
    return 'large'
  }

  return playerCount <= 4 ? 'medium' : 'small'
}

// between the page and what stands on it, so the faces and the bars are what stands out
export const panelGround = 'bg-[color-mix(in_oklab,var(--color-raised)_45%,var(--color-ink))]'

type PanelLook = {
  panel: string
  // the face is a square where the sides have the room, and a narrower cut where they don't
  face: string
  body: string
  name: string
  stock: string
  // the bar's height, and the room its total takes beside it
  bar: string
  barIcon: string
  barFigure: string
  total: string
  stat: string
  word: string
}

// on a phone every panel is the same, so these start at tailwind's sm
export const panelLooks: Record<PanelSize, PanelLook> = {
  large: {
    panel: 'sm:h-48 sm:p-2.5',
    face: 'sm:w-32 2xl:w-[10.75rem]',
    body: 'sm:py-2 sm:pr-3.5 sm:pl-6 2xl:pr-4 2xl:pl-7',
    name: 'sm:text-[1.45rem]',
    stock: 'sm:size-[2.1rem]',
    bar: 'sm:h-[2.45rem] sm:[--total-room:10.5rem]',
    barIcon: 'sm:size-[1.3rem]',
    barFigure: 'sm:text-[1.17rem]',
    total: 'sm:text-[2.45rem]',
    stat: 'sm:text-[1.9rem]',
    word: 'sm:text-[0.833rem]',
  },
  medium: {
    panel: 'sm:h-40 sm:p-2.5',
    face: 'sm:w-24 2xl:w-[8.75rem]',
    body: 'sm:py-1 sm:pr-2.5 sm:pl-5 2xl:pr-3.5 2xl:pl-6',
    name: 'sm:text-[1.17rem]',
    stock: 'sm:size-7',
    bar: 'sm:h-[1.9rem] sm:[--total-room:8.75rem]',
    barIcon: 'sm:size-[1.05rem]',
    barFigure: 'sm:text-[0.95rem]',
    total: 'sm:text-[1.9rem]',
    stat: 'sm:text-2xl',
    word: 'sm:text-[0.833rem] xl:max-2xl:text-xs',
  },
  small: {
    panel: 'sm:h-[8.25rem] sm:p-2',
    face: 'sm:w-20 2xl:w-[7.25rem]',
    body: 'sm:py-0.5 sm:pr-2 sm:pl-4 2xl:pr-3 2xl:pl-5',
    name: 'sm:text-base',
    stock: 'sm:size-6',
    bar: 'sm:h-6 sm:[--total-room:7.25rem]',
    barIcon: 'sm:size-4',
    barFigure: 'sm:text-sm',
    total: 'sm:text-2xl',
    stat: 'sm:text-xl',
    word: 'sm:text-xs',
  },
}
