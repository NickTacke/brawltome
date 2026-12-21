import optionsText from './content/viewer/options.md' with { type: 'text' }
import type { Markdown } from './markdown'
import { renderHeading, slugify } from './markdown'
import type { PageSection } from './page'
import type { ReadmeSection } from './readme-sections'
import { readReadme } from './readme-sections'

const noteMark = ' // '

type Fence = { language: string; lines: string[] }

type RenderedGroup = { html: string; section: PageSection }

function readFence(group: ReadmeSection): Fence {
  const [, language, code] = /^```(\w+)\n([\s\S]*?)\n```$/.exec(group.text) ?? []

  if (!language || !code) {
    throw new Error(`render the docs: the options under "${group.heading}" are not one code block`)
  }

  return { language, lines: code.split('\n') }
}

function highlightLines(code: string, language: string, markdown: Markdown): string[] {
  const { html } = markdown.block(`\`\`\`${language}\n${code}\n\`\`\``)

  const lines = html.slice(html.indexOf('<code>') + '<code>'.length, html.lastIndexOf('</code>')).split('\n')

  return lines.map((line) => line.replace(/^((?:<span[^>]*>)+) +/, '$1'))
}

// the prop, the call or the property a line of code is about
function nameIn(code: string): string {
  const name = /[\w-]+(?=[=(:]|$)/.exec(code)?.[0]

  if (!name) {
    throw new Error(`render the docs: no option in "${code.trim()}"`)
  }

  return name
}

function renderSwatch(line: string): string {
  const color = /: (#[0-9a-f]{6}|rgba\([\d., ]+\));/.exec(line)?.[1]

  return color ? `<i class="swatch" style="background: ${color}"></i>` : ''
}

// each line of the group's code beside its note. a line without a note is there so the code can be coloured, and
// isn't shown
function renderGroup(group: ReadmeSection, markdown: Markdown): RenderedGroup {
  const { language, lines } = readFence(group)
  const split = lines.map((line) => line.split(noteMark))
  const highlighted = highlightLines(split.map(([code]) => code).join('\n'), language, markdown)
  const options = split.flatMap(([code, note], index) => (note ? [{ code, note, html: highlighted[index] }] : []))

  const rows = options.map(
    ({ code, note, html }) => `<li><code>${html}</code><span>${renderSwatch(code)}${markdown.inline(note)}</span></li>`,
  )

  const id = slugify(group.heading)
  const section = { id, text: group.heading, names: options.map(({ code }) => nameIn(code)) }

  return {
    html: `<section class="option-group">${renderHeading(3, id, group.heading)}<ul>${rows.join('')}</ul></section>`,
    section,
  }
}

// every prop, call and colour with a few words, in the two columns the "---" line splits them into
export function renderOptions(markdown: Markdown): { html: string; sections: PageSection[] } {
  const columns = optionsText
    .split('\n---\n')
    .map((column) => readReadme(column).sections.map((group) => renderGroup(group, markdown)))

  const html = columns.map((groups) => `<div>${groups.map((group) => group.html).join('')}</div>`)

  return {
    html: `<div class="options">${html.join('')}</div>`,
    sections: columns.flat().map((group) => group.section),
  }
}
