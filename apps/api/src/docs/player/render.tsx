import { renderToString } from 'react-dom/server'
import { loadPlayerScript } from './bundle'
import { playerElementId } from './element'
import { Player } from './Player'
import { playerStyles } from './styles'

// drawn on the server with the still in place, so the page is whole before the script runs; the script then takes
// the same element over
export async function renderPlayer(): Promise<{ html: string; styles: string }> {
  const { path } = await loadPlayerScript()

  const html = `<div id="${playerElementId}">${renderToString(<Player />)}</div>
<script type="module" src="${path}"></script>`

  return { html, styles: playerStyles }
}
