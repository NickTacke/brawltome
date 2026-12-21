// the Solar icon set by 480 Design, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/): its 24px linear
// icons as @iconify-json/solar 1.2.18 has them. each page credits the set in its source
const icons = {
  // home-angle-linear
  home: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M7.71175 3.86711L6.32691 4.69205C4.02619 6.06258 2.87583 6.74785 2.33537 7.87519C1.79491 9.00253 1.98463 10.3211 2.36407 12.9581L2.64284 14.8955C3.13025 18.2829 3.37396 19.9766 4.54903 20.9884C5.72409 22.0002 7.44737 22.0002 10.8939 22.0002H13.1061C16.5526 22.0002 18.2759 22.0002 19.451 20.9884C20.626 19.9766 20.8697 18.2829 21.3572 14.8955L21.6359 12.9581C22.0154 10.3211 22.2051 9.00253 21.6646 7.87519C21.1242 6.74785 19.9738 6.06258 17.6731 4.69205L16.2882 3.86711C14.199 2.62253 13.1543 2.00024 12 2.00024C10.8457 2.00024 9.80104 2.62253 7.71175 3.86711Z"/><path d="M15 18H9"/></g>',
  // monitor-linear
  monitor:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M8 17H16C18.8284 17 20.2426 17 21.1213 16.1213C22 15.2426 22 13.8284 22 11V10C22 6.22876 22 4.34315 20.8284 3.17157C19.6569 2 17.7712 2 14 2H10C6.22876 2 4.34315 2 3.17157 3.17157C2 4.34315 2 6.22876 2 10V11C2 13.8284 2 15.2426 2.87868 16.1213C3.75736 17 5.17157 17 8 17Z"/><path d="M16 22H8"/><path d="M12 17L12 22"/><path d="M22 13H2"/></g>',
  // clapperboard-play-linear
  clapperboard:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M12 22C7.28595 22 4.92893 22 3.46447 20.5355C2 19.0711 2 16.714 2 12C2 7.28595 2 4.92893 3.46447 3.46447C4.92893 2 7.28595 2 12 2C16.714 2 19.0711 2 20.5355 3.46447C22 4.92893 22 7.28595 22 12C22 16.714 22 19.0711 20.5355 20.5355C19.0711 22 16.714 22 12 22Z"/><path d="M21.5 8H2.5"/><path d="M7 8L10.5 2.5"/><path d="M13.5 8L17 2.5"/><path d="M13.014 12.5852C14.338 13.4395 15 13.8666 15 14.5C15 15.1334 14.338 15.5605 13.014 16.4148C11.6719 17.2807 11.0008 17.7137 10.5004 17.3958C10 17.0779 10 16.2186 10 14.5C10 12.7814 10 11.9221 10.5004 11.6042C11.0008 11.2863 11.6719 11.7193 13.014 12.5852Z"/></g>',
  // plug-circle-linear
  plug: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M12 15.1082V20.1498C12 21.2635 11.0955 22.1875 10.0128 21.9673C5.44193 21.0381 2 16.9659 2 12.0832C2 6.51441 6.47715 2 12 2C17.5228 2 22 6.51441 22 12.0832C22 16.0744 19.7003 19.5239 16.3641 21.1581"/><path stroke-linejoin="round" d="M9 11.8C9 11.3582 9.35817 11 9.8 11H14.2C14.6418 11 15 11.3582 15 11.8V12C15 13.6569 13.6569 15 12 15C10.3431 15 9 13.6569 9 12V11.8Z"/><path d="M13.5 11V9"/><path d="M10.5 11V9"/></g>',
  // play-circle-linear
  play: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M9 9.21316L9 14.7868C9 15.7105 9.93371 16.2944 10.6935 15.8458L15.4137 13.059C16.1954 12.5974 16.1954 11.4026 15.4137 10.941L10.6935 8.15419C9.93371 7.70561 9 8.28947 9 9.21316Z"/></g>',
  // cpu-linear
  chip: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M10 17H14C15.4142 17 16.1213 17 16.5607 16.5607C17 16.1213 17 15.4142 17 14V10C17 8.58579 17 7.87868 16.5607 7.43934C16.1213 7 15.4142 7 14 7H10C8.58579 7 7.87868 7 7.43934 7.43934C7 7.87868 7 8.58579 7 10V14C7 15.4142 7 16.1213 7.43934 16.5607C7.87868 17 8.58579 17 10 17Z"/><path d="M12 20C8.22876 20 6.34315 20 5.17157 18.8284C4 17.6569 4 15.7712 4 12C4 8.22876 4 6.34315 5.17157 5.17157C6.34315 4 8.22876 4 12 4C15.7712 4 17.6569 4 18.8284 5.17157C20 6.34315 20 8.22876 20 12C20 15.7712 20 17.6569 18.8284 18.8284C17.6569 20 15.7712 20 12 20Z"/><path d="M4 12H2"/><path d="M22 12H20"/><path d="M4 9H2"/><path d="M22 9H20"/><path d="M4 15H2"/><path d="M22 15H20"/><path d="M12 20L12 22"/><path d="M12 2L12 4"/><path d="M9 20L9 22"/><path d="M9 2L9 4"/><path d="M15 20L15 22"/><path d="M15 2L15 4"/></g>',
  // document-text-linear
  document:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M11 22H13C16.7712 22 18.6569 22 19.8284 20.8284C21 19.6569 21 17.7712 21 14V10C21 6.22876 21 4.34315 19.8284 3.17157C18.6569 2 16.7712 2 13 2H11C7.22876 2 5.34315 2 4.17157 3.17157C3 4.34315 3 6.22876 3 10V14C3 17.7712 3 19.6569 4.17157 20.8284C5.34315 22 7.22876 22 11 22Z"/><path d="M8 12H16"/><path d="M8 8H16"/><path d="M8 16H13"/></g>',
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
