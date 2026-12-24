// the Solar icon set by 480 Design, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/): its 24px linear
// icons as @iconify-json/solar 1.2.18 has them. each page credits the set in its source
const icons = {
  // arrow-left-linear
  arrowLeft:
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M20 12H4M10 18L4 12L10 6"/>',
  // arrow-right-linear
  arrowRight:
    '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 12H20M14 18L20 12L14 6"/>',
  // book-linear
  book: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M10 22H14C16.8284 22 18.2426 22 19.1213 21.1213C20 20.2426 20 18.8284 20 16V8C20 5.17157 20 3.75736 19.1213 2.87868C18.2426 2 16.8284 2 14 2H10C7.17157 2 5.75736 2 4.87868 2.87868C4 3.75736 4 5.17157 4 8V16C4 18.8284 4 20.2426 4.87868 21.1213C5.75736 22 7.17157 22 10 22Z"/><path d="M19.8978 16H7.89778C6.96781 16 6.50282 16 6.12132 16.1022C5.08604 16.3796 4.2774 17.1883 4 18.2235"/><path d="M8 7H16"/><path d="M8 10.5H13"/></g>',
  // box-minimalistic-linear
  box: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M17.5777 4.43152L15.5777 3.38197C13.8221 2.46066 12.9443 2 12 2C11.0557 2 10.1779 2.46066 8.42229 3.38197L6.42229 4.43152C4.27063 5.56066 3.19479 6.12523 2.5974 7.13974C2 8.15425 2 9.41667 2 11.9415V12.0585C2 14.5833 2 15.8458 2.5974 16.8603C3.19479 17.8748 4.27063 18.4393 6.42229 19.5685L8.42229 20.618C10.1779 21.5393 11.0557 22 12 22C12.9443 22 13.8221 21.5393 15.5777 20.618L17.5777 19.5685C19.7294 18.4393 20.8052 17.8748 21.4026 16.8603C22 15.8458 22 14.5833 22 12.0585V11.9415C22 9.41667 22 8.15425 21.4026 7.13974C20.8052 6.12523 19.7294 5.56066 17.5777 4.43152Z"/><path d="M21 7.5L12 12M12 12L3 7.5M12 12V21.5"/></g>',
  // check-circle-linear
  check:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path stroke-linejoin="round" d="M8.5 12.5L10.5 14.5L15.5 9.5"/></g>',
  // compass-linear
  compass:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M13.024 14.5601C13.5166 14.363 13.763 14.2645 13.9562 14.095C14.0055 14.0518 14.0518 14.0055 14.095 13.9562C14.2645 13.763 14.363 13.5166 14.5601 13.024C15.484 10.7142 15.946 9.5593 15.4977 8.89964C15.3914 8.74324 15.2565 8.60834 15.1001 8.50206C14.4405 8.0538 13.2856 8.51575 10.9758 9.43966C10.4831 9.63673 10.2368 9.73527 10.0435 9.90474C9.99429 9.94792 9.94792 9.99429 9.90474 10.0435C9.73527 10.2368 9.63673 10.4831 9.43967 10.9758C8.51575 13.2856 8.0538 14.4405 8.50206 15.1001C8.60834 15.2565 8.74324 15.3914 8.89964 15.4977C9.5593 15.946 10.7142 15.484 13.024 14.5601Z"/></g>',
  // crown-linear
  crown:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M20 10.5L19.9823 10.4999C19.5357 10.4947 19.1359 10.2944 18.8645 9.98013C18.6374 9.71724 18.5 9.37466 18.5 9C18.5 8.17157 19.1716 7.5 20 7.5C20.8284 7.5 21.5 8.17157 21.5 9C21.5 9.82843 20.8284 10.5 20 10.5Z"/><path d="M19.9823 10.4999C20.033 10.8783 19.9684 11.4789 19.8706 12.3884L19.6872 14.0931C19.3851 16.9019 19.234 19.3063 18.2879 20.1531C17.3418 21 15.9239 21 13.0879 21H10.9121C8.07613 21 6.65817 21 5.71208 20.1531C4.76598 19.3063 4.61492 16.9019 4.3128 14.0931L4.12945 12.3884C4.03162 11.4789 3.96702 10.8783 4.01771 10.4999"/><path d="M4.01771 10.4999L4 10.5C3.17157 10.5 2.5 9.82843 2.5 9C2.5 8.17157 3.17157 7.5 4 7.5C4.82843 7.5 5.5 8.17157 5.5 9C5.5 9.37466 5.36264 9.71724 5.13553 9.98012C4.86406 10.2944 4.46434 10.4947 4.01771 10.4999Z"/><path d="M11.0925 6.78259C10.9345 7.03553 10.7592 7.34978 10.5498 7.72534L10.5498 7.72534L8.76027 10.9339C8.42077 11.5426 8.25102 11.847 7.99642 11.9591C7.85535 12.0212 7.69969 12.0429 7.54691 12.0218C7.27118 11.9837 7.02403 11.7375 6.52971 11.2451L6.52967 11.2451C5.88804 10.6059 5.46177 10.1813 5.13574 9.98007"/><path d="M12 7C11.6732 7 11.3647 6.92163 11.0923 6.78265C10.444 6.45187 10 5.77778 10 5C10 3.89543 10.8954 3 12 3C13.1046 3 14 3.89543 14 5C14 5.77778 13.556 6.45187 12.9077 6.78265C12.6353 6.92163 12.3268 7 12 7Z"/><path d="M12.9077 6.78259C13.0658 7.03553 13.241 7.34978 13.4505 7.72534L15.24 10.9339C15.5795 11.5426 15.7492 11.847 16.0038 11.9591C16.1449 12.0212 16.3006 12.0429 16.4533 12.0218C16.7291 11.9837 16.9762 11.7375 17.4705 11.2451C18.1122 10.6059 18.5385 10.1813 18.8645 9.98007"/><path d="M5 17.5H19"/></g>',
  // copy-linear
  copy: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M12 22H15C17.8284 22 19.2426 22 20.1213 21.1213C21 20.2426 21 18.8284 21 16V11C21 8.17157 21 6.75736 20.1213 5.87868C19.2426 5 17.8284 5 15 5H12C9.17157 5 7.75736 5 6.87868 5.87868C6 6.75736 6 8.17157 6 11V16C6 18.8284 6 20.2426 6.87868 21.1213C7.75736 22 9.17157 22 12 22Z"/><path d="M6 19C4.34315 19 3 17.6569 3 16V10C3 6.22876 3 4.34315 4.17157 3.17157C5.34315 2 7.22876 2 11 2H15C16.6569 2 18 3.34315 18 5"/></g>',
  // danger-circle-linear
  danger:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M12 7V13"/><path stroke-linejoin="round" d="M12 16H12.0001"/></g>',
  // document-text-linear
  documentText:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M11 22H13C16.7712 22 18.6569 22 19.8284 20.8284C21 19.6569 21 17.7712 21 14V10C21 6.22876 21 4.34315 19.8284 3.17157C18.6569 2 16.7712 2 13 2H11C7.22876 2 5.34315 2 4.17157 3.17157C3 4.34315 3 6.22876 3 10V14C3 17.7712 3 19.6569 4.17157 20.8284C5.34315 22 7.22876 22 11 22Z"/><path d="M8 12H16"/><path d="M8 8H16"/><path d="M8 16H13"/></g>',
  // hashtag-linear
  hashtag:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path d="M10 3L5 21"/><path d="M19 3L14 21"/><path d="M22 9H4"/><path d="M20 16H2"/></g>',
  // file-play-linear
  filePlay:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path stroke-linejoin="round" d="M3.17139 3.17157C4.34296 2 6.23851 2 10.0296 2C11.5546 2 12.3173 2.00011 13.0093 2.26562C13.7012 2.53114 14.2651 3.03857 15.3929 4.05365L19.3516 7.61621C20.6558 8.78998 21.3078 9.3774 21.6538 10.1543C21.9998 10.9312 22 11.8079 22 13.5625V14C22 17.7712 22 19.6566 20.8284 20.8281C19.6569 21.9997 17.7712 22 14 22L9.9969 21.9997C6.22761 21.9997 4.34284 21.9997 3.17157 20.8284C2 19.6569 2 17.7712 2 14V9.9982C2 6.22817 2 4.34296 3.17139 3.17157Z"/><path d="M13 2.2627V5.0003C13 7.35732 13 8.53583 13.7322 9.26806C14.4645 10.0003 15.643 10.0003 18 10.0003H21.58"/><path d="M9.86676 12.6021C11.4556 13.6272 12.25 14.1398 12.25 14.8998C12.25 15.6598 11.4556 16.1724 9.86676 17.1976C8.25623 18.2367 7.45096 18.7563 6.85048 18.3748C6.25 17.9933 6.25 16.9621 6.25 14.8998C6.25 12.8375 6.25 11.8063 6.85048 11.4248C7.45096 11.0433 8.25623 11.5629 9.86676 12.6021Z"/></g>',
  // magnifier-linear
  magnifier:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="11.5" cy="11.5" r="9.5"/><path d="M18.2168 18.2178L21.9994 22.0004"/></g>',
  // shield-linear
  shield:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M21 11.9914C21 11.4234 21 10.8996 21 10.4167C21 7.21907 21 5.62028 20.6225 5.08241C20.245 4.54454 18.7417 4.02996 15.7351 3.00079L15.1623 2.80472C13.595 2.26824 12.8114 2 12 2C11.1886 2 10.405 2.26824 8.83772 2.80472L8.26491 3.00079C5.25832 4.02996 3.75503 4.54454 3.37752 5.08241C3 5.62028 3 7.21907 3 10.4167C3 10.8996 3 11.4234 3 11.9914C3 17.6294 7.23896 20.3655 9.89856 21.5273C10.62 21.8424 10.9807 22 12 22C13.0193 22 13.38 21.8424 14.1014 21.5273C16.761 20.3655 21 17.6294 21 11.9914Z"/><path d="M3 11L12 8L21 11"/><path d="M12 2V21.5"/></g>',
  // users-group-rounded-linear
  users:
    '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><circle cx="9" cy="6" r="4"/><path d="M15 9C16.6569 9 18 7.65685 18 6C18 4.34315 16.6569 3 15 3"/><ellipse cx="9" cy="17" rx="7" ry="4"/><path d="M18 14C19.7542 14.3847 21 15.3589 21 16.5C21 17.5293 19.9863 18.4229 18.5 18.8704"/></g>',
} as const

export type IconName = keyof typeof icons

// an area's icon says what it is about, so the list stays easy to scan as areas are added
const areaIcons: Record<string, IconName> = {
  players: 'users',
  legends: 'crown',
  guilds: 'shield',
  replays: 'filePlay',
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
