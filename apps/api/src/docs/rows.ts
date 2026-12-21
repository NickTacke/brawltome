import type { Chunk } from './chunks'
import { listChunks } from './chunks'
import type { Heading, MarkdownRenderer, RenderedMarkdown } from './markdown'

// a part made in code, with the headings it brings to the page
export type Embeds = Record<string, RenderedMarkdown>

type CodeChunk = Extract<Chunk, { kind: 'code' }>

type Row = { lead: Chunk | undefined; asides: CodeChunk[] }

// text starts a row and the code after it joins that row; an embed is a row of its own
function listRows(chunks: Chunk[]): Row[] {
  const rows: Row[] = []

  for (const chunk of chunks) {
    const last = rows.at(-1)

    if (chunk.kind !== 'code') {
      rows.push({ lead: chunk, asides: [] })
      continue
    }

    if (!last || last.lead?.kind === 'embed') {
      rows.push({ lead: undefined, asides: [chunk] })
      continue
    }

    last.asides.push(chunk)
  }

  return rows
}

function renderChunk(chunk: Chunk, markdown: MarkdownRenderer, embeds: Embeds, headings: Heading[]): string {
  const rendered = chunk.kind === 'embed' ? embeds[chunk.name] : markdown(chunk.text)

  if (rendered === undefined) {
    throw new Error(`render the docs: a page embeds a part that doesn't exist: ${JSON.stringify(chunk)}`)
  }

  headings.push(...rendered.headings)

  return rendered.html
}

// several code blocks next to one text say the same in different forms, so the page script makes them tabs.
// JSON is what comes back, and stays a block of its own under them
function renderAsides(asides: CodeChunk[], markdown: MarkdownRenderer): string {
  const render = (chunk: CodeChunk) => markdown(chunk.text).html
  const forms = asides.filter((chunk) => chunk.language !== 'json').map(render)
  const answers = asides.filter((chunk) => chunk.language === 'json').map(render)
  const tabs = forms.length > 1 ? `<div class="code-tabs">${forms.join('')}</div>` : forms.join('')

  return `${tabs}${answers.join('')}`
}

function renderRow(row: Row, markdown: MarkdownRenderer, embeds: Embeds, headings: Heading[]): string {
  const lead = row.lead ? renderChunk(row.lead, markdown, embeds, headings) : ''
  const asides = renderAsides(row.asides, markdown)
  const startsSection = row.lead?.kind === 'prose' && row.lead.text.startsWith('## ')
  const sectionClass = startsSection ? ' row-section' : ''

  if (lead === '' || asides === '') {
    return `<div class="row${sectionClass}">${lead}${asides}</div>`
  }

  return `<div class="row row-split${sectionClass}"><div class="row-text">${lead}</div><div class="row-aside">${asides}</div></div>`
}

export function renderRows(text: string, markdown: MarkdownRenderer, embeds: Embeds = {}): RenderedMarkdown {
  const headings: Heading[] = []
  const rows = listRows(listChunks(text)).map((row) => renderRow(row, markdown, embeds, headings))

  return { html: rows.join('\n'), headings }
}
