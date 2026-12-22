import type { ReactNode } from 'react'
import { FilterSelect } from '../FilterSelect'
import type { GuildOrder } from './guild-board-search'
import { guildOrders } from './guild-board-search'

type OrderProps = { order: GuildOrder; onOrder: (order: GuildOrder) => void }

function OrderTabs({ order, onOrder }: OrderProps) {
  return (
    <fieldset
      aria-label="Ranked by"
      className="flex h-11 items-center gap-0.5 rounded-control border border-line p-1 max-sm:hidden"
    >
      {guildOrders.map(({ value, label }) => {
        const isPicked = value === order

        return (
          <button
            key={value}
            type="button"
            aria-pressed={isPicked}
            onClick={() => onOrder(value)}
            className={`h-full rounded-md px-3.5 text-sm font-semibold whitespace-nowrap transition-colors ${isPicked ? 'bg-raised text-strong' : 'text-soft hover:text-strong'}`}
          >
            {label}
          </button>
        )
      })}
    </fieldset>
  )
}

type GuildControlsProps = OrderProps & { find: ReactNode; range: ReactNode }

// below a desktop the search takes a row of its own above the rest
export function GuildControls({ order, onOrder, find, range }: GuildControlsProps) {
  return (
    <div className="mt-6 mb-4 flex flex-wrap items-center gap-3 max-sm:mt-4">
      <div className="max-xl:w-full xl:order-3 xl:ml-auto">{find}</div>
      <OrderTabs order={order} onOrder={onOrder} />
      <div className="sm:hidden">
        <FilterSelect label="Ranked by" isLabelHidden isBoxed value={order} options={guildOrders} onChange={onOrder} />
      </div>
      <div className="ml-auto empty:hidden xl:order-4 xl:ml-0">{range}</div>
    </div>
  )
}
