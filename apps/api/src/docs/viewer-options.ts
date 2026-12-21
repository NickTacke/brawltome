import optionsText from './content/viewer/options.md' with { type: 'text' }
import type { Markdown } from './markdown'
import type { ReadmeSection } from './readme-sections'
import { readReadme } from './readme-sections'

const noteMark = ' // '
const firstColumn = new Set(['Source', 'Playback', 'Markers', 'Your own code'])

type Fence = { language: string; lines: string[] }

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

function renderSwatch(line: string): string {
  const color = /: (#[0-9a-f]{6}|rgba\([\d., ]+\));/.exec(line)?.[1]

  return color ? `<i class="swatch" style="background: ${color}"></i>` : ''
}

// each line of the group's code beside its note. a line without a note is there so the code can be coloured, and
// isn't shown
function renderGroup(group: ReadmeSection, markdown: Markdown): string {
  const { language, lines } = readFence(group)
  const split = lines.map((line) => line.split(noteMark))
  const highlighted = highlightLines(split.map(([code]) => code).join('\n'), language, markdown)

  const rows = split.flatMap(([code, note], index) => {
    if (note === undefined) {
      return []
    }

    return [`<li><code>${highlighted[index]}</code><span>${renderSwatch(code)}${markdown.inline(note)}</span></li>`]
  })

  return `<section class="option-group"><h3>${group.heading}</h3><ul>${rows.join('')}</ul></section>`
}

// every prop, call and colour with a few words, in two columns of groups
export function renderOptions(markdown: Markdown): string {
  const groups = readReadme(optionsText).sections
  const left = groups.filter(({ heading }) => firstColumn.has(heading))
  const right = groups.filter(({ heading }) => !firstColumn.has(heading))
  const renderColumn = (column: ReadmeSection[]) => column.map((group) => renderGroup(group, markdown)).join('')

  return `<div class="options"><div>${renderColumn(left)}</div><div>${renderColumn(right)}</div></div>`
}
