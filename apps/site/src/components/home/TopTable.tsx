import type { ReactNode } from 'react'

// a grid per row, as on the leaderboard, so the columns can change with the screen
export function TopTable({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <table className="-mx-3 mt-3 block">
      <thead className="block border-y border-line/40 max-md:hidden">{head}</thead>
      <tbody className="block max-md:border-t max-md:border-line/40 max-md:pt-1">{children}</tbody>
    </table>
  )
}
