// the Solar icon set by 480 Design, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/): its 24px linear
// icons as @iconify-json/solar 1.2.18 has them. each page credits the set in its source
const icons = {
  // file-play-linear
  filePlay:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path stroke-linejoin="round" d="M3.17139 3.17157C4.34296 2 6.23851 2 10.0296 2C11.5546 2 12.3173 2.00011 13.0093 2.26562C13.7012 2.53114 14.2651 3.03857 15.3929 4.05365L19.3516 7.61621C20.6558 8.78998 21.3078 9.3774 21.6538 10.1543C21.9998 10.9312 22 11.8079 22 13.5625V14C22 17.7712 22 19.6566 20.8284 20.8281C19.6569 21.9997 17.7712 22 14 22L9.9969 21.9997C6.22761 21.9997 4.34284 21.9997 3.17157 20.8284C2 19.6569 2 17.7712 2 14V9.9982C2 6.22817 2 4.34296 3.17139 3.17157Z"/><path d="M13 2.2627V5.0003C13 7.35732 13 8.53583 13.7322 9.26806C14.4645 10.0003 15.643 10.0003 18 10.0003H21.58"/><path d="M9.86676 12.6021C11.4556 13.6272 12.25 14.1398 12.25 14.8998C12.25 15.6598 11.4556 16.1724 9.86676 17.1976C8.25623 18.2367 7.45096 18.7563 6.85048 18.3748C6.25 17.9933 6.25 16.9621 6.25 14.8998C6.25 12.8375 6.25 11.8063 6.85048 11.4248C7.45096 11.0433 8.25623 11.5629 9.86676 12.6021Z"/></g>',
  // magnifier-linear
  magnifier:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="11.5" cy="11.5" r="9.5"/><path d="M18.2168 18.2178L21.9994 22.0004"/></g>',
} as const

export type IconName = keyof typeof icons

// an area's icon says what it is about, so the list stays easy to scan as areas are added
const areaIcons: Record<string, IconName> = {
  'replay-api': 'filePlay',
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
