import { useState } from 'react'
import type { EsportsProfile } from '../../../server/load-player'
import { ModeChoices } from '../history/ModeChoices'
import { MobileCollapse } from '../MobileCollapse'
import { sectionTitle } from '../player-styles'
import { EsportsHeadline } from './EsportsHeadline'
import type { EsportsMode, EsportsResult } from './esports-format'
import { FinishBar } from './FinishBar'
import { finishParts } from './finish-parts'
import { ResultRows } from './ResultRows'

const esportsModes: EsportsMode[] = ['1v1', '2v2']
// with fewer events a bar says less than the results themselves
const fewestForBar = 12

function Finishes({ results }: { results: EsportsResult[] }) {
  const [openLabel, setOpenLabel] = useState<string | null>(null)
  const parts = finishParts(results)
  const open = parts.find(({ label }) => label === openLabel)

  return (
    <>
      <FinishBar
        parts={parts}
        openLabel={openLabel}
        onPick={(label) => setOpenLabel(label === openLabel ? null : label)}
      />
      {/* each part starts with its best few, and closed */}
      {open && <ResultRows key={open.label} results={open.results} />}
    </>
  )
}

function useModes(results: EsportsResult[]) {
  const [pickedMode, setPickedMode] = useState<EsportsMode | null>(null)
  const resultsOf = (mode: EsportsMode) => results.filter((result) => result.mode === mode)
  const modes = esportsModes.filter((mode) => resultsOf(mode).length > 0)
  const firstWithBar = modes.find((mode) => resultsOf(mode).length >= fewestForBar)

  // too few for a bar in either mode, so they share one list
  if (!firstWithBar) {
    return { modes: [], mode: null, shown: results, setPickedMode }
  }

  const mode = pickedMode ?? firstWithBar

  return { modes, mode, shown: resultsOf(mode), setPickedMode }
}

export function EsportsSection({ esports }: { esports: EsportsProfile }) {
  const { modes, mode, shown, setPickedMode } = useModes(esports.results)
  const { rankings, earnings } = esports
  const View = shown.length >= fewestForBar ? Finishes : ResultRows

  return (
    <section aria-labelledby="esports">
      <MobileCollapse
        title="Esports"
        titleId="esports"
        titleClassName={sectionTitle}
        summary={<EsportsHeadline rankings={rankings} earnings={earnings} mode={modes.length > 1 ? mode : null} />}
        headerEnd={mode && <ModeChoices label="Esports mode" modes={modes} current={mode} onChange={setPickedMode} />}
        isHeaderEndHiddenWhenClosed
      >
        <div key={mode} className="@container">
          <View results={shown} />
        </div>
      </MobileCollapse>
    </section>
  )
}
