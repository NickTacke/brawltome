import type { ReactNode } from 'react'
import { useWidthRem } from './use-width'

export type SwarmItem = { key: string; position: number; sizeRem: number; node: ReactNode }
type Placed = SwarmItem & { left: number; bottom: number }

const gapRem = 0.1875

// items stack in columns one item wide, so the pile is a histogram made of its items
export function placeSwarm(items: SwarmItem[], widthRem: number): Placed[] {
  const columnRem = Math.max(...items.map(({ sizeRem }) => sizeRem), 1) + gapRem
  const columnCount = Math.max(1, Math.floor((widthRem + gapRem) / columnRem))
  const stepRem = widthRem / columnCount
  const heights = new Map<number, number>()

  return items.map((item) => {
    const column = Math.min(columnCount - 1, Math.max(0, Math.floor(item.position * columnCount)))
    const bottom = heights.get(column) ?? 0

    heights.set(column, bottom + item.sizeRem + gapRem)

    return { ...item, left: column * stepRem + (stepRem - item.sizeRem) / 2, bottom }
  })
}

export function Swarm({ items, children }: { items: SwarmItem[]; children?: ReactNode }) {
  const { ref, widthRem } = useWidthRem(94)
  const placed = placeSwarm(items, widthRem)
  const heightRem = Math.max(...placed.map((item) => item.bottom + item.sizeRem), 1)

  return (
    <div ref={ref} className="relative" style={{ height: `${heightRem}rem` }}>
      {children}
      {placed.map((item) => (
        <div
          key={item.key}
          className="absolute transition-[left,bottom,width,height] duration-300 ease-out motion-reduce:transition-none"
          style={{
            left: `${item.left}rem`,
            bottom: `${item.bottom}rem`,
            width: `${item.sizeRem}rem`,
            height: `${item.sizeRem}rem`,
          }}
        >
          {item.node}
        </div>
      ))}
    </div>
  )
}
