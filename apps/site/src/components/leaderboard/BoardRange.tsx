import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatWhole } from '../../lib'
import { PagerArrow, pageRange, previousPage } from '../Pager'
import { pageCount } from '../page-number'
import { needsPager } from '../RankingPager'

export type BoardRangeProps = {
  page: number
  pageSize: number
  totalRows: number
  // the last page the api serves
  lastPage: number
  onPage: (page: number) => void
}

const arrowSize = 'h-full w-10'

// so a reader doesn't have to scroll to the end to turn the page
export function BoardRange({ page, pageSize, totalRows, lastPage, onPage }: BoardRangeProps) {
  const { first, last } = pageRange(page, pageSize, totalRows)
  const pages = pageCount(totalRows, pageSize, lastPage)

  if (!needsPager(pages, page)) {
    return null
  }

  return (
    <nav
      aria-label="Leaderboard pages, top"
      className="flex h-11 items-center justify-between rounded-control border border-line"
    >
      <PagerArrow
        label="Previous page"
        sizeStyle={arrowSize}
        isDisabled={page <= 1}
        onPress={() => onPage(previousPage(page, pages))}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
      </PagerArrow>
      <span className="numeric text-sm whitespace-nowrap text-soft">
        <span className="font-semibold text-strong">
          {formatWhole(first)}–{formatWhole(last)}
        </span>
        {` of ${formatWhole(totalRows)}`}
      </span>
      <PagerArrow label="Next page" sizeStyle={arrowSize} isDisabled={page >= pages} onPress={() => onPage(page + 1)}>
        <ChevronRight className="size-4" aria-hidden="true" />
      </PagerArrow>
    </nav>
  )
}
