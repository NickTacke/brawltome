import type { ReactNode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { inspectorElementId, pageDataId, playerElementId, replayStatesElementId } from './element'
import type { FirstAnswers } from './Inspector'
import { Inspector } from './Inspector'
import { Player } from './Player'
import { ReplayStates } from './ReplayStates'
import type { ReplayStatesData } from './replay-states'

function isFirstAnswers(value: unknown): value is FirstAnswers {
  return typeof value === 'object' && value !== null && Object.values(value).every((item) => typeof item === 'string')
}

function isReplayStatesData(value: unknown): value is ReplayStatesData {
  return typeof value === 'object' && value !== null && 'match' in value && 'readyCode' in value
}

function readPageData<Data>(isData: (value: unknown) => value is Data): Data {
  const data: unknown = JSON.parse(document.getElementById(pageDataId)?.textContent ?? 'null')

  if (!isData(data)) {
    throw new Error('start the docs player: the page has no data for it')
  }

  return data
}

// one script for every page with a player, and each has one of these
function hydrate(id: string, render: () => ReactNode): void {
  const element = document.getElementById(id)

  if (element) {
    hydrateRoot(element, render())
  }
}

hydrate(playerElementId, () => <Player />)
hydrate(inspectorElementId, () => <Inspector firstAnswers={readPageData(isFirstAnswers)} />)
hydrate(replayStatesElementId, () => <ReplayStates data={readPageData(isReplayStatesData)} />)
