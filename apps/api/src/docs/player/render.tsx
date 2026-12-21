import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { loadPlayerScript } from './bundle'
import { firstAnswersId, inspectorElementId, playerElementId } from './element'
import { readFirstAnswers } from './first-answers'
import { Inspector } from './Inspector'
import { Player } from './Player'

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

export async function renderInspector(): Promise<string> {
  const firstAnswers = await readFirstAnswers()
  // a "<" could close the script element early
  const json = JSON.stringify(firstAnswers).replaceAll('<', String.raw`\u003c`)

  return `<script type="application/json" id="${firstAnswersId}">${json}</script>
${await renderInPage(inspectorElementId, <Inspector firstAnswers={firstAnswers} />)}`
}
