import { useState } from 'react'
import type { EsportsProfile } from '../../../server/load-player'
import { ModeChoices } from '../history/ModeChoices'
import { MobileCollapse } from '../MobileCollapse'
import { sectionTitle } from '../player-styles'
import { EsportsHeadline } from './EsportsHeadline'
import type { EsportsResult } from './esports-format'
import { FinishBar } from './FinishBar'
import { finishParts } from './finish-parts'
import { OfficialToggle } from './OfficialToggle'
import { ResultRows } from './ResultRows'
import { useShownResults } from './use-shown-results'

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

export function EsportsSection({ esports }: { esports: EsportsProfile }) {
  const { rankings, earnings, results } = esports
  const { modes, mode, setPickedMode, shown, hasBar, ...official } = useShownResults(results)
  const View = hasBar ? Finishes : ResultRows

  const controls = mode && (
    <div className="flex items-center gap-2">
      {official.hasOfficialFilter && (
        <OfficialToggle isOn={official.isOfficialOnly} onChange={official.setIsOfficialOnly} />
      )}
      <ModeChoices label="Esports mode" modes={modes} current={mode} onChange={setPickedMode} />
    </div>
  )

  return (
    <section aria-labelledby="esports">
      <MobileCollapse
        title="Esports"
        titleId="esports"
        titleClassName={sectionTitle}
        summary={<EsportsHeadline rankings={rankings} earnings={earnings} mode={modes.length > 1 ? mode : null} />}
        headerEnd={controls}
        isHeaderEndHiddenWhenClosed
      >
        <div key={mode} className="@container">
          <View results={shown} />
        </div>
      </MobileCollapse>
    </section>
  )
}
