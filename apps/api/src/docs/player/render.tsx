import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { loadPlayerScript } from './bundle'
import { inspectorElementId, pageDataId, playerElementId, replayStatesElementId } from './element'
import { readExampleReplay } from './example-replay'
import { readFirstAnswers } from './first-answers'
import { Inspector } from './Inspector'
import { Player } from './Player'
import { ReplayStates } from './ReplayStates'
import { readyCodeOf } from './replay-states'

// drawn on the server with the still in place, so the page is whole before the script runs; the script then takes
// the same element over
async function renderInPage(id: string, content: ReactNode): Promise<string> {
  const { path } = await loadPlayerScript()

  return `<div id="${id}">${renderToString(content)}</div>
<script type="module" src="${path}"></script>`
}

export function renderPlayer(): Promise<string> {
  return renderInPage(playerElementId, <Player />)
}

// the browser's component starts from the same data the server drew with
function renderData(data: unknown): string {
  // a "<" could close the script element early
  const json = JSON.stringify(data).replaceAll('<', String.raw`\u003c`)

  return `<script type="application/json" id="${pageDataId}">${json}</script>`
}

export async function renderInspector(): Promise<string> {
  const firstAnswers = await readFirstAnswers()

  return `${renderData(firstAnswers)}
${await renderInPage(inspectorElementId, <Inspector firstAnswers={firstAnswers} />)}`
}

export async function renderReplayStates(): Promise<string> {
  const replay = await readExampleReplay()
  const data = { match: replay.match, readyCode: readyCodeOf(replay.timeline) }

  return `${renderData(data)}
${await renderInPage(replayStatesElementId, <ReplayStates data={data} />)}`
}
