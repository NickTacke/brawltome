import type { Markdown } from './markdown'
import { renderHeading, slugify } from './markdown'
import { renderOptions } from './options'
import { packageStyles } from './package-styles'
import type { PageContent, PageSection } from './page'
import type { ReadmeSection } from './readme-sections'
import { labelledCode, readReadme, sectionNamed } from './readme-sections'
import { renderTasks } from './tasks'

type PackagePage = {
  readme: string
  player: string
  // the labels of the README example's code blocks, in their order, and the one that takes the wide column
  example: { labels: string[]; wide: string }
  tasks: string
  options: { heading: string; lead: string; text: string }
}

const headings = { setup: 'Set it up', tasks: 'What do you want to do?' }

const toSection = (text: string): PageSection => ({ id: slugify(text), text })

const h2 = (text: string) => renderHeading(2, slugify(text), text)

// the README's own code, so a change to it shows here too
function renderSetup(sections: ReadmeSection[], example: PackagePage['example'], markdown: Markdown): string {
  const install = sectionNamed(sections, 'Install')
  const requirements = install.text.replaceAll(/^```[\s\S]*?^```$/gm, '')
  const [terminal] = labelledCode(install, ['Terminal'])
  const blocks = labelledCode(sectionNamed(sections, 'Example'), example.labels)
  const wideIndex = example.labels.indexOf(example.wide)
  const besideText = [requirements, terminal, ...blocks.filter((_, index) => index !== wideIndex)]
  const render = (text: string) => markdown.block(text).html

  return `<div>${h2(headings.setup)}${besideText.map(render).join('')}</div>${render(blocks[wideIndex])}`
}

// a player, how to set the package up, what to do with it and everything it has, each part under a line of its own
export function renderPackagePage(page: PackagePage, markdown: Markdown): PageContent {
  const { opening, sections } = readReadme(page.readme)
  const [title, lead] = opening.split('\n\n')
  const tasks = renderTasks(page.tasks, markdown)
  const options = renderOptions(page.options.text, markdown)

  const html = `${markdown.block(title).html}
<div class="player-lead">${markdown.block(lead.split('\n')[0]).html}</div>
${page.player}
<section class="part setup">${renderSetup(sections, page.example, markdown)}</section>
<section class="part">${h2(headings.tasks)}${tasks.html}</section>
<section class="part">${h2(page.options.heading)}<div class="options-lead">${markdown.block(page.options.lead).html}</div>${options.html}</section>`

  return {
    title: title.replace(/^# @brawltome\//, ''),
    html,
    styles: packageStyles,
    sections: [headings.setup, headings.tasks, page.options.heading].map(toSection),
    searchOnly: [...tasks.sections, ...options.sections],
  }
}
