// wider than the shared page column, so an overview page uses the space beside it on large screens
export const widePage =
  'xl:relative xl:left-1/2 xl:w-[min(calc(100vw-3.5625rem-8rem),102.5rem)] xl:-translate-x-1/2 ultrawide:w-[min(calc(100vw-3.5625rem-8rem),127.5rem)]'

export const columns =
  'grid gap-x-14 gap-y-4 xl:grid-cols-[22.5rem_minmax(0,1fr)] 2xl:grid-cols-[25rem_minmax(0,1fr)] ultrawide:grid-cols-[28.75rem_minmax(0,1fr)]'

export const stackedSections =
  'divide-y divide-line/50 [&>*]:py-6 max-xl:[&>*]:py-4 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0'
