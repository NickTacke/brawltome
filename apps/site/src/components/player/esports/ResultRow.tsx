import { ChevronDown } from 'lucide-react'
import { legendAvatarUrl } from '../../guild/legend-avatar-url'
import type { EsportsResult } from './esports-format'
import {
  eventDay,
  eventWhen,
  formatSetRecord,
  isNoShow,
  ordinal,
  placementColour,
  placementGround,
} from './esports-format'
import { RunStrip } from './RunStrip'

type ResultRowProps = {
  result: EsportsResult
  // where the list has both modes
  hasMode: boolean
  isOpen: boolean
  onToggle: () => void
}

function EventName({ result, hasMode }: Pick<ResultRowProps, 'result' | 'hasMode'>) {
  const details = [eventWhen(result), hasMode ? result.mode : null, result.isOnline ? null : 'LAN']
    .filter(Boolean)
    .join(' · ')

  return (
    <span className="flex min-w-0 flex-1 items-center gap-2.5 @max-[36rem]:flex-col @max-[36rem]:items-start @max-[36rem]:gap-0 @max-[36rem]:leading-tight">
      <span title={result.heading} className="max-w-full truncate font-semibold text-strong">
        {result.title}
      </span>
      <span className="max-w-full shrink-0 truncate text-sm text-soft @max-[36rem]:text-xs">{details}</span>
      {result.legendKey && (
        <img
          src={legendAvatarUrl(result.legendKey)}
          alt=""
          className="size-7 shrink-0 rounded bg-raised object-cover object-top @max-[36rem]:hidden"
        />
      )}
    </span>
  )
}

function hasRun(result: EsportsResult): boolean {
  return result.sets.length > 0 && !isNoShow(result)
}

function SetsCell({ result }: { result: EsportsResult }) {
  if (isNoShow(result)) {
    return <span className="shrink-0 text-sm font-semibold text-soft">DQ</span>
  }

  if (!result.setRecord) {
    return null
  }

  return (
    <span className="shrink-0 font-bold text-strong">
      <span className="sr-only">Sets </span>
      {formatSetRecord(result.setRecord)}
    </span>
  )
}

function RowCells({ result, hasMode, isOpen }: Omit<ResultRowProps, 'onToggle'>) {
  return (
    <>
      <span
        className={`flex h-full w-18 shrink-0 items-center justify-center text-lg font-bold @max-[36rem]:w-14 @max-[36rem]:text-base ${placementColour(result.placement)}`}
        style={{ backgroundColor: placementGround(result.placement) }}
      >
        {ordinal(result.placement)}
      </span>
      <EventName result={result} hasMode={hasMode} />
      <SetsCell result={result} />
      <span className="w-14 shrink-0 text-right text-sm text-soft @max-[36rem]:hidden">
        {eventDay(result.startTime)}
      </span>
      <ChevronDown
        aria-hidden="true"
        className={`mr-2 size-4 shrink-0 text-soft transition-transform duration-200 motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''} ${hasRun(result) ? '' : 'invisible'}`}
      />
    </>
  )
}

const rowLook = 'numeric flex h-12 w-full items-center gap-4 text-left @max-[36rem]:gap-3'

// one event on one line, and under it the run it was
export function ResultRow({ result, hasMode, isOpen, onToggle }: ResultRowProps) {
  const cells = <RowCells result={result} hasMode={hasMode} isOpen={isOpen} />

  if (!hasRun(result)) {
    return <div className={rowLook}>{cells}</div>
  }

  return (
    <>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className={`${rowLook} cursor-pointer transition-colors hover:bg-white/[0.04] focus-visible:-outline-offset-2 ${isOpen ? 'bg-white/[0.04]' : ''}`}
      >
        {cells}
      </button>
      {isOpen && <RunStrip sets={result.sets} />}
    </>
  )
}
