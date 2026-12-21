import type { Markdown } from './markdown'
import { renderHeading, slugify } from './markdown'
import type { PageContent, PageSection } from './page'
import { renderPlayer } from './player/render'
import type { ReadmeSection } from './readme-sections'
import { labelledCode, readReadme, sectionNamed } from './readme-sections'

const headings = { setup: 'Set it up', props: 'Props', more: 'More' }

// what a closed fold says is in it. a group of props says their names instead
const hints: Record<string, string> = {
  Handle: 'play, seek and stop from your own code',
  Overlays: 'what each one draws',
  Keyboard: 'space, arrows, J L, N P, C, F',
  Styling: 'colours and corners',
  'What it shows': 'while a replay is read, drawn or missing',
  'Asking again': 'when the viewer asks your route again',
}

const toSection = (text: string): PageSection => ({ id: slugify(text), text })

const h2 = (text: string) => renderHeading(2, slugify(text), text)

function renderFold(section: ReadmeSection, hint: string, markdown: Markdown): string {
  const summary = `<summary><span class="fold-title">${section.heading}</span><span class="fold-hint">${hint}</span></summary>`

  return `<details class="fold" id="${slugify(section.heading)}">${summary}<div class="fold-body">${markdown.block(section.text).html}</div></details>`
}

// the first name of each row in a table of props
function propNamesIn(section: ReadmeSection): string {
  const names = [...section.text.matchAll(/^\| `(\w+)`/gm)].map(([, name]) => `<code>${name}</code>`)

  return names.join(' ')
}

function hintOf(section: ReadmeSection): string {
  const hint = hints[section.heading]

  if (!hint) {
    throw new Error(`render the docs: the viewer's README section "${section.heading}" has no hint in viewer-page.ts`)
  }

  return hint
}

function renderSetup(sections: ReadmeSection[], markdown: Markdown): string {
  const install = sectionNamed(sections, 'Install')
  const block = (text: string) => markdown.block(text).html
  const requirements = install.text.replaceAll(/^```[\s\S]*?^```$/gm, '')
  const [terminal] = labelledCode(install, ['Terminal'])
  const [server, page] = labelledCode(sectionNamed(sections, 'Example'), ['server.ts', 'page.tsx'])
  const [handle] = labelledCode(sectionNamed(sections, 'Handle'), ['page.tsx, with buttons of your own'])

  return `${h2(headings.setup)}${block(requirements)}<div class="setup"><div>${[terminal, page, handle].map(block).join('')}</div>${block(server)}</div>`
}

const usedElsewhere = new Set(['Install', 'Example', 'Props'])

// the README's own text, arranged around the player: how to set it up under it, and everything to look up in folds
export async function renderViewerPage(readme: string, markdown: Markdown): Promise<PageContent> {
  const { opening, sections } = readReadme(readme)
  const [title, lead] = opening.split('\n\n')
  const props = sectionNamed(sections, 'Props')
  const groups = props.subsections
  const others = sections.filter((section) => !usedElsewhere.has(section.heading))
  const more = [...others, ...sectionNamed(sections, 'Example').subsections]
  const propFolds = groups.map((group) => renderFold(group, propNamesIn(group), markdown))
  const moreFolds = more.map((section) => renderFold(section, hintOf(section), markdown))
  const { html: player, styles } = await renderPlayer()

  const html = `${markdown.block(title).html}
<div class="player-lead">${markdown.block(lead.split('\n')[0]).html}</div>
${player}
${renderSetup(sections, markdown)}
<div class="lookup">
<section>${h2(headings.props)}${markdown.block(props.text).html}${propFolds.join('')}</section>
<section>${h2(headings.more)}${moreFolds.join('')}</section>
</div>`

  return {
    title: title.replace(/^# @brawltome\//, ''),
    html,
    styles,
    sections: Object.values(headings).map(toSection),
    folds: [...groups, ...more].map((section) => toSection(section.heading)),
  }
}
