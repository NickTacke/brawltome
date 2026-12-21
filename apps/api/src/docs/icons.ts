// the Solar icon set by 480 Design, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/): its 24px linear
// icons as @iconify-json/solar 1.2.18 has them. each page credits the set in its source
const icons = {
  // clapperboard-play-linear
  clapperboard:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M12 22C7.28595 22 4.92893 22 3.46447 20.5355C2 19.0711 2 16.714 2 12C2 7.28595 2 4.92893 3.46447 3.46447C4.92893 2 7.28595 2 12 2C16.714 2 19.0711 2 20.5355 3.46447C22 4.92893 22 7.28595 22 12C22 16.714 22 19.0711 20.5355 20.5355C19.0711 22 16.714 22 12 22Z"/><path d="M21.5 8H2.5"/><path d="M7 8L10.5 2.5"/><path d="M13.5 8L17 2.5"/><path d="M13.014 12.5852C14.338 13.4395 15 13.8666 15 14.5C15 15.1334 14.338 15.5605 13.014 16.4148C11.6719 17.2807 11.0008 17.7137 10.5004 17.3958C10 17.0779 10 16.2186 10 14.5C10 12.7814 10 11.9221 10.5004 11.6042C11.0008 11.2863 11.6719 11.7193 13.014 12.5852Z"/></g>',
  // magnifier-linear
  magnifier:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="11.5" cy="11.5" r="9.5"/><path d="M18.2168 18.2178L21.9994 22.0004"/></g>',
} as const

export type IconName = keyof typeof icons

// an area's icon says what it is about, so the list stays easy to scan as areas are added
const areaIcons: Record<string, IconName> = {
  'replay-api': 'clapperboard',
}

export function areaIconOf(areaName: string): IconName {
  const icon = areaIcons[areaName]

  if (!icon) {
    throw new Error(`render the docs: the area "${areaName}" has no icon; add one to areaIcons in icons.ts`)
  }

  return icon
}

export const iconCredit = '<!-- icons: Solar by 480 Design, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ -->'

// drawn in the text colour, so an icon follows its link's hover and current states
export function renderIcon(name: IconName): string {
  return `<svg class="icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`
}
