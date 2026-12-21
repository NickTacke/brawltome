import options from './content/api-client/options.md' with { type: 'text' }
import tasks from './content/api-client/tasks.md' with { type: 'text' }
import type { Markdown } from './markdown'
import { renderPackagePage } from './package-page'
import type { PageContent } from './page'
import { renderReplayStates } from './player/render'

const callsLead = `Every type is exported by name, such as \`ReplayMatch\` and \`ReplayPlayerStats\`: the
[README](https://github.com/NickTacke/brawltome/tree/master/packages/api-client#api) lists them. The
[reference](/docs/reference/replay-api) has every field.`

export async function renderClientPage(readme: string, markdown: Markdown): Promise<PageContent> {
  const page = {
    readme,
    player: await renderReplayStates(),
    example: { labels: ['brawltome.ts', 'upload.ts'], wide: 'upload.ts' },
    tasks,
    options: { heading: 'Every call', lead: callsLead, text: options },
  }

  return renderPackagePage(page, markdown)
}
