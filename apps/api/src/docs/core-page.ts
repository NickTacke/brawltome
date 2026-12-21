import options from './content/replay-core/options.md' with { type: 'text' }
import tasks from './content/replay-core/tasks.md' with { type: 'text' }
import type { Markdown } from './markdown'
import { renderPackagePage } from './package-page'
import type { PageContent } from './page'
import { renderInspector } from './player/render'

const callsLead = `Distances are in the game's level units, with y pointing down. What each call returns, and the finer
points, are in the [README](https://github.com/NickTacke/brawltome/tree/master/packages/replay-core#readme).`

export async function renderCorePage(readme: string, markdown: Markdown): Promise<PageContent> {
  const page = {
    readme,
    player: await renderInspector(),
    example: { labels: ['match.ts', 'draw.ts'], wide: 'draw.ts' },
    tasks,
    options: { heading: 'Every call', lead: callsLead, text: options },
  }

  return renderPackagePage(page, markdown)
}
