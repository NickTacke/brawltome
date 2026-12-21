import options from './content/replay-viewer/options.md' with { type: 'text' }
import tasks from './content/replay-viewer/tasks.md' with { type: 'text' }
import type { Markdown } from './markdown'
import { renderPackagePage } from './package-page'
import type { PageContent } from './page'
import { renderPlayer } from './player/render'

const optionsLead = `Only \`src\` or \`replay\` is needed. To run a value from your own page, drop \`default\` from its name and
follow its \`on…Change\`. Types, defaults and the finer points are in the
[README](https://github.com/NickTacke/brawltome/tree/master/packages/replay-viewer#readme).`

export async function renderViewerPage(readme: string, markdown: Markdown): Promise<PageContent> {
  const page = {
    readme,
    player: await renderPlayer(),
    example: { labels: ['server.ts', 'page.tsx'], wide: 'server.ts' },
    tasks,
    options: { heading: 'Every option', lead: optionsLead, text: options },
  }

  return renderPackagePage(page, markdown)
}
