import type { Markdown } from './markdown'
import { renderHeading, slugify } from './markdown'
import type { PageContent, PageSection } from './page'
import { renderPlayer } from './player/render'
import type { ReadmeSection } from './readme-sections'
import { labelledCode, readReadme, sectionNamed } from './readme-sections'
import { renderOptions } from './viewer-options'
import { viewerStyles } from './viewer-styles'
import { renderTasks } from './viewer-tasks'

const headings = { setup: 'Set it up', tasks: 'What do you want to do?', options: 'Every option' }

const optionsLead = `Only \`src\` or \`replay\` is needed. To run a value from your own page, drop \`default\` from its name and
follow its \`on…Change\`. Types, defaults and the finer points are in the
[README](https://github.com/NickTacke/brawltome/tree/master/packages/replay-viewer#readme).`

const toSection = (text: string): PageSection => ({ id: slugify(text), text })

const h2 = (text: string) => renderHeading(2, slugify(text), text)

// the README's own code, so a change to it shows here too
function renderSetup(sections: ReadmeSection[], markdown: Markdown): string {
  const install = sectionNamed(sections, 'Install')
  const block = (text: string) => markdown.block(text).html
  const requirements = install.text.replaceAll(/^```[\s\S]*?^```$/gm, '')
  const [terminal] = labelledCode(install, ['Terminal'])
  const [server, page] = labelledCode(sectionNamed(sections, 'Example'), ['server.ts', 'page.tsx'])

  return `<div>${h2(headings.setup)}${[requirements, terminal, page].map(block).join('')}</div>${block(server)}`
}

// the player, how to set it up, what to do with it and every option, each part under a line of its own
export async function renderViewerPage(readme: string, markdown: Markdown): Promise<PageContent> {
  const { opening, sections } = readReadme(readme)
  const [title, lead] = opening.split('\n\n')
  const tasks = renderTasks(markdown)
  const options = renderOptions(markdown)
  const player = await renderPlayer()

  const html = `${markdown.block(title).html}
<div class="player-lead">${markdown.block(lead.split('\n')[0]).html}</div>
${player}
<section class="part setup">${renderSetup(sections, markdown)}</section>
<section class="part">${h2(headings.tasks)}${tasks.html}</section>
<section class="part">${h2(headings.options)}<div class="options-lead">${markdown.block(optionsLead).html}</div>${options.html}</section>`

  return {
    title: title.replace(/^# @brawltome\//, ''),
    html,
    styles: viewerStyles,
    sections: Object.values(headings).map(toSection),
    searchOnly: [...tasks.sections, ...options.sections],
  }
}
