import type { ReactNode, RefObject } from 'react'

type DodgeLayoutProps = {
  // what can be chosen: all dodges and every reason
  list: ReactNode[]
  // none while the section waits for its dodges
  listRef?: RefObject<HTMLDivElement | null>
  // the picture of what is chosen
  screen: ReactNode
  // which way its dodges went
  graph: ReactNode
}

// the list, the picture of what is chosen in it, and the ways its dodges went. on a narrow screen the picture comes
// first and stays in view over the other two, as that is where a tap on either plays
export function DodgeLayout({ list, listRef, screen, graph }: DodgeLayoutProps) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:h-[28rem] xl:grid-cols-[16rem_minmax(0,1fr)_28rem] xl:grid-rows-[minmax(0,1fr)] xl:gap-3.5 2xl:grid-cols-[21rem_minmax(0,1fr)_30rem]">
      {/* under the bar of the players, which stays at the top of the page */}
      <div className="top-[3.75rem] z-10 grid min-h-0 max-xl:sticky xl:order-2">{screen}</div>
      <div ref={listRef} className="grid min-h-0 content-start gap-1.5 xl:order-1 xl:auto-rows-[minmax(0,4rem)]">
        {list}
      </div>
      {/* isolated, so no part of it comes over the picture it passes under */}
      <div className="isolate grid min-h-0 min-w-0 xl:order-3">{graph}</div>
    </div>
  )
}
