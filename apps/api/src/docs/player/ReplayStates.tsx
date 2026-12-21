import { ReplayViewer } from '@brawltome/replay-viewer'
import { useEffect, useState } from 'react'
import { CodePanel } from './CodePanel'
import type { ReplayStatesData, StateName } from './replay-states'
import { answerCode, answerIn, failures, noteOf, waysThere } from './replay-states'
import { useViewerOnDemand, ViewerStage } from './ViewerStage'

type StateGroupProps = {
  label: string
  states: ReadonlyArray<{ name: StateName }>
  isWide?: boolean
  picked: StateName
  onPick: (state: StateName) => void
}

function StateGroup({ label, states, isWide, picked, onPick }: StateGroupProps) {
  return (
    <div role="group" aria-label={label}>
      <span className="player-label">{label}</span>
      <div className={isWide ? 'player-overlays is-wide' : 'player-overlays'}>
        {states.map(({ name }) => (
          <button key={name} type="button" aria-pressed={name === picked} onClick={() => onPick(name)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

// the api-client's page: each answer getReplay gives, and what the viewer shows for it
export function ReplayStates({ data }: { data: ReplayStatesData }) {
  const [state, setState] = useState<StateName>('ready')
  const onDemand = useViewerOnDemand()
  const { isDrawn, pause } = onDemand
  const isHidden = state !== 'ready'

  // once it is drawn: a match that still loads plays when the reader comes back to it
  useEffect(() => {
    if (isHidden && isDrawn) {
      pause()
    }
  }, [isHidden, isDrawn, pause])

  return (
    <div className="player">
      <div className="player-stage">
        <div hidden={isHidden}>
          <ViewerStage onDemand={onDemand} viewer={{}} />
        </div>
        {state !== 'ready' && <ReplayViewer key={state} replay={answerIn(state, data.match)} />}
      </div>
      <div className="player-controls">
        <StateGroup label="What getReplay answers" states={waysThere} picked={state} onPick={setState} />
        <StateGroup label="Or why there is nothing to play" states={failures} isWide picked={state} onPick={setState} />
        <p className="player-note">{noteOf(state)}</p>
      </div>
      <CodePanel label="Console" code={answerCode(state, data)} />
    </div>
  )
}
